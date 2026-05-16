import { useMemo, useState } from "react";
import { BarChart2, Download, TrendingDown } from "lucide-react";
import {
  XAxis, YAxis, Tooltip,
  ResponsiveContainer, BarChart, Bar, Cell,
} from "recharts";
import { useStocks } from "../../lib/dataHooks";
import { useFunds } from "../../lib/dataHooks";
import { useHoldings } from "../../lib/holdingsHooks";
import { usePriceStore, useUIStore } from "../../lib/store";
import { fundMetrics, aggregate, exportToCsv } from "../../lib/calculations";
import {
  colorForChange, formatMoney, formatNumber, formatPercent,
  daysBetween, getFinancialYear,
} from "../../lib/format";
import type { Exchange } from "../../types";

type Tab = "unrealized" | "realized" | "tax";
type FY = "FY 2023-24" | "FY 2024-25" | "FY 2025-26" | "ALL";

export default function PnLPage() {
  const { currency } = useUIStore();
  const stocksHook = useStocks();
  const fundsHook  = useFunds();
  const holdingsHook = useHoldings();
  const { quotes }  = usePriceStore();
  const [tab, setTab] = useState<Tab>("unrealized");
  const [fy, setFY]   = useState<FY>("FY 2025-26");

  const stocks   = stocksHook.stocks;
  const funds    = fundsHook.funds;
  const holdings = holdingsHook.holdings;

  // Enrich with live prices
  const enrichedStocks = useMemo(() => stocks.map((s) => {
    const exchange = (s.exchange ?? "NSE") as Exchange;
    const key = `${s.ticker}.${exchange === "NSE" ? "NS" : "BO"}`;
    const live = quotes[key];
    const currentPrice = live?.price ?? s.currentPrice;
    const dayChange = live?.changePercent ?? 0;
    const invested = s.quantity * s.avgPrice;
    const current  = s.quantity * currentPrice;
    const pnl      = current - invested;
    const pnlPct   = invested > 0 ? (pnl / invested) * 100 : 0;
    const holdingDays = daysBetween(s.purchaseDate);
    return { ...s, currentPrice, invested, current, pnl, pnlPct, dayChange, holdingDays };
  }), [stocks, quotes]);

  const mfAgg    = useMemo(() => aggregate(funds, fundMetrics), [funds]);
  const stockAgg = useMemo(() => ({
    invested: enrichedStocks.reduce((a, s) => a + s.invested, 0),
    current:  enrichedStocks.reduce((a, s) => a + s.current, 0),
    pnl:      enrichedStocks.reduce((a, s) => a + s.pnl, 0),
    pct:      0,
  }), [enrichedStocks]);

  const totalInvested = mfAgg.invested + stockAgg.invested;
  const totalCurrent  = mfAgg.current  + stockAgg.current;
  const totalPnl      = totalCurrent   - totalInvested;
  const totalPct      = totalInvested  > 0 ? (totalPnl / totalInvested) * 100 : 0;

  const todayPnl = useMemo(() =>
    enrichedStocks.reduce((a, s) => a + (s.current * s.dayChange) / 100, 0),
    [enrichedStocks]
  );

  const performersData = [...enrichedStocks]
    .sort((a, b) => b.pnlPct - a.pnlPct)
    .slice(0, 10)
    .map((s) => ({ name: s.ticker, pnl: s.pnl, pct: s.pnlPct }));

  // ── Realized P&L from SELL holdings ─────────────────────────
  const realizedRows = useMemo(() => {
    // Group all transactions by symbol
    const bySymbol: Record<string, typeof holdings> = {};
    for (const h of holdings) {
      if (!bySymbol[h.symbol]) bySymbol[h.symbol] = [];
      bySymbol[h.symbol].push(h);
    }

    const rows: Array<{
      symbol: string;
      companyName: string;
      sellDate: string;
      qty: number;
      avgBuyPrice: number;
      sellPrice: number;
      pnl: number;
      holdingDays: number;
      isSTCG: boolean;
      fy: string;
    }> = [];

    for (const [, txns] of Object.entries(bySymbol)) {
      const buys  = txns.filter((t) => t.transactionType === "BUY");
      const sells = txns.filter((t) => t.transactionType === "SELL");
      if (sells.length === 0) continue;

      const totalBuyQty = buys.reduce((a, b) => a + b.quantity, 0);
      const totalBuyAmt = buys.reduce((a, b) => a + b.quantity * b.buyPrice, 0);
      const avgBuyPrice = totalBuyQty > 0 ? totalBuyAmt / totalBuyQty : 0;
      const firstBuyDate = buys
        .slice()
        .sort((a, b) => a.buyDate.localeCompare(b.buyDate))[0]?.buyDate;

      for (const sell of sells) {
        const pnl = sell.quantity * (sell.buyPrice - avgBuyPrice);
        const holdingDays = firstBuyDate ? daysBetween(firstBuyDate, sell.buyDate) : 0;
        rows.push({
          symbol: sell.symbol,
          companyName: sell.companyName,
          sellDate: sell.buyDate,
          qty: sell.quantity,
          avgBuyPrice,
          sellPrice: sell.buyPrice,
          pnl,
          holdingDays,
          isSTCG: holdingDays < 365,
          fy: getFinancialYear(sell.buyDate),
        });
      }
    }
    return rows.sort((a, b) => b.sellDate.localeCompare(a.sellDate));
  }, [holdings]);

  const fyRealizedRows = realizedRows.filter((r) => fy === "ALL" || r.fy === fy);
  const stcgTotal    = fyRealizedRows.filter((r) => r.isSTCG).reduce((a, r) => a + Math.max(0, r.pnl), 0);
  const ltcgTotal    = fyRealizedRows.filter((r) => !r.isSTCG).reduce((a, r) => a + Math.max(0, r.pnl), 0);
  const ltcgTaxable  = Math.max(0, ltcgTotal - 100_000);
  const estimatedTax = stcgTotal * 0.15 + ltcgTaxable * 0.10;
  const totalRealizedPnl = fyRealizedRows.reduce((a, r) => a + r.pnl, 0);

  const exportPnL = () => {
    exportToCsv(
      enrichedStocks.map((s) => ({
        ticker: s.ticker,
        name: s.name,
        qty: s.quantity,
        avg_price: s.avgPrice,
        current_price: s.currentPrice,
        invested: s.invested.toFixed(2),
        current_value: s.current.toFixed(2),
        pnl: s.pnl.toFixed(2),
        pnl_pct: s.pnlPct.toFixed(2),
        holding_days: s.holdingDays,
        type: s.holdingDays < 365 ? "STCG" : "LTCG",
      })),
      `pnl-report-${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <BarChart2 className="h-5 w-5 text-accent-blue" />
            P&amp;L Report
          </h1>
          <p className="section-subtitle">Unrealized &amp; realized gains across your portfolio</p>
        </div>
        <button onClick={exportPnL} className="btn-secondary">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Total Invested"  value={formatMoney(totalInvested, currency)} color="" />
        <SummaryCard label="Current Value"   value={formatMoney(totalCurrent, currency)}  color="" />
        <SummaryCard label="Unrealized P&L"  value={formatMoney(totalPnl, currency)}
          sub={formatPercent(totalPct)} color={colorForChange(totalPnl)} />
        <SummaryCard label="Today's P&L"     value={formatMoney(todayPnl, currency)}
          color={colorForChange(todayPnl)} />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-surface-border">
        {([
          { key: "unrealized", label: "Unrealized P&L" },
          { key: "realized",   label: `Realized P&L${realizedRows.length ? ` (${realizedRows.length})` : ""}` },
          { key: "tax",        label: "Tax Summary" },
        ] as Array<{ key: Tab; label: string }>).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === key
                ? "border-accent-blue text-accent-blue"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Unrealized tab ───────────────────────────────────── */}
      {tab === "unrealized" && (
        <>
          {performersData.length > 0 && (
            <div className="card p-5">
              <h2 className="font-semibold text-text-primary mb-4">Performance by Stock (P&amp;L %)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={performersData} layout="vertical" margin={{ left: 60 }}>
                    <XAxis type="number" tick={{ fill: "#475569", fontSize: 11 }} tickLine={false} axisLine={false}
                      tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`} />
                    <YAxis type="category" dataKey="name"
                      tick={{ fill: "#94A3B8", fontSize: 11, fontFamily: "JetBrains Mono" }}
                      tickLine={false} axisLine={false} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="card px-3 py-2 text-xs space-y-1">
                            <div className="font-mono font-medium text-text-primary">{payload[0].payload.name as string}</div>
                            <div className={colorForChange(payload[0].value as number)}>
                              {formatPercent(payload[0].value as number)}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="pct" radius={[0, 4, 4, 0]}>
                      {performersData.map((d, i) => (
                        <Cell key={i} fill={d.pct >= 0 ? "#10B981" : "#EF4444"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="p-4 border-b border-surface-border">
              <h2 className="font-semibold text-text-primary">Unrealized Positions</h2>
            </div>
            {enrichedStocks.length === 0 ? (
              <div className="p-12 text-center text-text-secondary text-sm">
                Add stock holdings in the Portfolio section to see P&amp;L
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stock</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Avg Price</th>
                      <th className="text-right">Current</th>
                      <th className="text-right">Invested</th>
                      <th className="text-right">Value</th>
                      <th className="text-right">P&amp;L (₹)</th>
                      <th className="text-right">P&amp;L %</th>
                      <th className="text-right">Days</th>
                      <th>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrichedStocks.map((s) => (
                      <tr key={s.id} className={s.pnl >= 0 ? "" : "bg-loss-bg/20"}>
                        <td>
                          <div className="font-mono text-sm font-semibold text-text-primary">{s.ticker}</div>
                          <div className="text-xs text-text-tertiary">{s.name}</div>
                        </td>
                        <td className="text-right tabular text-sm">{formatNumber(s.quantity, 0)}</td>
                        <td className="text-right tabular text-sm">{formatNumber(s.avgPrice)}</td>
                        <td className="text-right tabular text-sm">{formatNumber(s.currentPrice)}</td>
                        <td className="text-right tabular text-sm text-text-secondary">{formatMoney(s.invested, currency)}</td>
                        <td className="text-right tabular text-sm">{formatMoney(s.current, currency)}</td>
                        <td className={`text-right tabular text-sm font-medium ${colorForChange(s.pnl)}`}>
                          {s.pnl >= 0 ? "+" : ""}{formatMoney(s.pnl, currency)}
                        </td>
                        <td className={`text-right tabular text-sm ${colorForChange(s.pnlPct)}`}>
                          {formatPercent(s.pnlPct)}
                        </td>
                        <td className="text-right text-xs text-text-tertiary">{s.holdingDays}d</td>
                        <td>
                          <span className={`chip text-xs ${s.holdingDays < 365 ? "chip-loss" : "chip-profit"}`}>
                            {s.holdingDays < 365 ? "STCG" : "LTCG"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Realized tab ─────────────────────────────────────── */}
      {tab === "realized" && (
        <>
          {realizedRows.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="card p-4">
                <div className="text-xs text-text-tertiary mb-1">Total Realized P&amp;L</div>
                <div className={`tabular text-xl font-semibold ${colorForChange(totalRealizedPnl)}`}>
                  {formatMoney(totalRealizedPnl, currency)}
                </div>
              </div>
              <div className="card p-4">
                <div className="text-xs text-text-tertiary mb-1">STCG Gains</div>
                <div className="tabular text-xl font-semibold text-loss">
                  {formatMoney(stcgTotal, currency)}
                </div>
                <div className="text-xs text-text-tertiary mt-1">15% tax applicable</div>
              </div>
              <div className="card p-4">
                <div className="text-xs text-text-tertiary mb-1">LTCG Gains</div>
                <div className="tabular text-xl font-semibold text-profit">
                  {formatMoney(ltcgTotal, currency)}
                </div>
                <div className="text-xs text-text-tertiary mt-1">10% above ₹1L</div>
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="p-4 border-b border-surface-border">
              <h2 className="font-semibold text-text-primary">Realized Transactions</h2>
            </div>
            {realizedRows.length === 0 ? (
              <div className="p-12 text-center">
                <TrendingDown className="h-10 w-10 text-text-tertiary mx-auto mb-3" />
                <h2 className="font-medium text-text-primary mb-2">No Realized P&amp;L Yet</h2>
                <p className="text-text-secondary text-sm">
                  Log SELL transactions in the Portfolio tab to see realized gains/losses here.
                  STCG and LTCG are calculated automatically using average cost method.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th className="text-right">Qty Sold</th>
                      <th className="text-right">Avg Buy</th>
                      <th className="text-right">Sell Price</th>
                      <th className="text-right">Realized P&amp;L</th>
                      <th className="text-right">Days Held</th>
                      <th>Type</th>
                      <th>Sell Date</th>
                      <th>FY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {realizedRows.map((r, i) => (
                      <tr key={i}>
                        <td>
                          <div className="font-mono text-sm font-semibold text-text-primary">{r.symbol}</div>
                          <div className="text-xs text-text-tertiary truncate max-w-36">{r.companyName}</div>
                        </td>
                        <td className="text-right tabular text-sm">{formatNumber(r.qty, 0)}</td>
                        <td className="text-right tabular text-sm text-text-secondary">{formatNumber(r.avgBuyPrice)}</td>
                        <td className="text-right tabular text-sm">{formatNumber(r.sellPrice)}</td>
                        <td className={`text-right tabular text-sm font-semibold ${colorForChange(r.pnl)}`}>
                          {r.pnl >= 0 ? "+" : ""}{formatMoney(r.pnl, currency)}
                        </td>
                        <td className="text-right text-xs text-text-tertiary">{r.holdingDays}d</td>
                        <td>
                          <span className={`chip text-xs ${r.isSTCG ? "chip-loss" : "chip-profit"}`}>
                            {r.isSTCG ? "STCG" : "LTCG"}
                          </span>
                        </td>
                        <td className="text-sm text-text-secondary">{r.sellDate}</td>
                        <td className="text-xs text-text-tertiary">{r.fy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Tax Summary tab ───────────────────────────────────── */}
      {tab === "tax" && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {(["FY 2023-24", "FY 2024-25", "FY 2025-26", "ALL"] as FY[]).map((f) => (
              <button
                key={f}
                onClick={() => setFY(f)}
                className={`px-3 py-1.5 text-xs rounded-button border transition-colors ${
                  fy === f
                    ? "bg-accent-blue/10 text-accent-blue border-accent-blue/30"
                    : "border-surface-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TaxCard
              label="Short Term Capital Gain (STCG)"
              amount={stcgTotal}
              rate="15%"
              tax={stcgTotal * 0.15}
              currency={currency}
            />
            <TaxCard
              label="Long Term Capital Gain (LTCG)"
              amount={ltcgTotal}
              rate="10% above ₹1L"
              tax={ltcgTaxable * 0.10}
              currency={currency}
              note="₹1L exemption applied"
            />
            <div className="card p-5">
              <div className="text-xs text-text-tertiary mb-2">Estimated Total Tax</div>
              <div className="tabular text-2xl font-bold text-warning">
                {formatMoney(estimatedTax, currency)}
              </div>
              <div className="text-xs text-text-tertiary mt-2">
                Estimate only. Consult a CA for precise tax computation.
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-text-primary mb-4">Current Holdings — Tax Classification</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-button border border-surface-border p-4">
                <div className="text-xs text-text-tertiary mb-1">STCG Positions (&lt; 1 year)</div>
                <div className="text-xl font-semibold text-loss">
                  {enrichedStocks.filter((s) => s.holdingDays < 365).length}
                </div>
                <div className="text-xs text-text-tertiary mt-1">15% tax on gains if sold now</div>
              </div>
              <div className="rounded-button border border-surface-border p-4">
                <div className="text-xs text-text-tertiary mb-1">LTCG Positions (≥ 1 year)</div>
                <div className="text-xl font-semibold text-profit">
                  {enrichedStocks.filter((s) => s.holdingDays >= 365).length}
                </div>
                <div className="text-xs text-text-tertiary mt-1">10% above ₹1L exemption</div>
              </div>
            </div>
          </div>

          <p className="disclaimer text-center">
            Tax estimates are indicative. This is NOT tax advice. Consult a chartered accountant for your actual liability.
          </p>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub, color }: {
  label: string; value: string; sub?: string; color: string;
}) {
  return (
    <div className="card p-4">
      <div className="text-xs text-text-tertiary mb-2">{label}</div>
      <div className={`tabular text-xl font-semibold ${color || "text-text-primary"}`}>{value}</div>
      {sub && <div className={`text-xs mt-1 ${color || "text-text-secondary"}`}>{sub}</div>}
    </div>
  );
}

function TaxCard({ label, amount, rate, tax, currency, note }: {
  label: string; amount: number; rate: string; tax: number;
  currency: "INR" | "USD" | "EUR" | "GBP"; note?: string;
}) {
  return (
    <div className="card p-5">
      <div className="text-xs text-text-tertiary mb-1">{label}</div>
      <div className={`tabular text-lg font-semibold ${colorForChange(amount)}`}>
        {formatMoney(amount, currency)}
      </div>
      <div className="text-xs text-text-tertiary mt-2">Rate: {rate}</div>
      <div className="tabular text-sm font-medium text-warning mt-1">
        Tax: {formatMoney(tax, currency)}
      </div>
      {note && <div className="text-xs text-text-tertiary mt-1">{note}</div>}
    </div>
  );
}
