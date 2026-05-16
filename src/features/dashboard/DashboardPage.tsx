import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFunds, useStocks } from "../../lib/dataHooks";
import { usePriceStore, useUIStore } from "../../lib/store";
import { fetchQuotes } from "../../lib/market";
import { fundMetrics, aggregate } from "../../lib/calculations";
import {
  colorForChange,
  formatMoney,
  formatMoneyCompact,
  formatPercent,
  formatNumber,
} from "../../lib/format";
import type { Exchange } from "../../types";

const SECTOR_COLORS = [
  "#3B82F6","#10B981","#F59E0B","#EF4444","#8B5CF6",
  "#0EA5E9","#F97316","#EC4899","#14B8A6","#84CC16",
];

export default function DashboardPage() {
  const { currency } = useUIStore();
  const fundsHook = useFunds();
  const stocksHook = useStocks();
  const { quotes, setQuotes, isRefreshing } = usePriceStore();
  const [refreshing, setRefreshing] = useState(false);

  const funds  = fundsHook.funds;
  const stocks = stocksHook.stocks;

  const loading = fundsHook.loading || stocksHook.loading;

  // Aggregate MF metrics
  const mfAgg = useMemo(() => aggregate(funds, fundMetrics), [funds]);

  // Compute stock P&L using live prices where available, else stored price
  const stockPositions = useMemo(() => {
    return stocks.map((s) => {
      const key = `${s.ticker}.${(s.exchange ?? "NSE") === "NSE" ? "NS" : "BO"}`;
      const liveQuote = quotes[key];
      const currentPrice = liveQuote?.price ?? s.currentPrice;
      const change = liveQuote?.changePercent ?? 0;
      const invested = s.quantity * s.avgPrice;
      const current  = s.quantity * currentPrice;
      return {
        ...s,
        currentPrice,
        invested,
        current,
        pnl: current - invested,
        pnlPct: invested === 0 ? 0 : ((current - invested) / invested) * 100,
        change,
        liveFetched: !!liveQuote,
      };
    });
  }, [stocks, quotes]);

  const stockAgg = useMemo(() => {
    const invested = stockPositions.reduce((a, s) => a + s.invested, 0);
    const current  = stockPositions.reduce((a, s) => a + s.current, 0);
    const pnl      = current - invested;
    const pct      = invested === 0 ? 0 : (pnl / invested) * 100;
    return { invested, current, pnl, pct };
  }, [stockPositions]);

  const totalInvested = mfAgg.invested + stockAgg.invested;
  const totalCurrent  = mfAgg.current  + stockAgg.current;
  const totalPnl      = totalCurrent   - totalInvested;
  const totalPct      = totalInvested  === 0 ? 0 : (totalPnl / totalInvested) * 100;

  const todayPnl = useMemo(() => {
    return stockPositions.reduce(
      (acc, s) => acc + (s.current * s.change) / 100,
      0
    );
  }, [stockPositions]);

  // Refresh live prices for all tracked stocks
  const handleRefresh = async () => {
    if (!stocks.length) return;
    setRefreshing(true);
    const symbols = stocks.map((s) => ({
      symbol: s.ticker,
      exchange: (s.exchange ?? "NSE") as Exchange,
    }));
    const freshQuotes = await fetchQuotes(symbols);
    setQuotes(freshQuotes);
    setRefreshing(false);
  };

  // Auto-refresh on mount
  useEffect(() => {
    if (stocks.length) void handleRefresh();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stocks.length]);

  // Sector allocation for donut chart
  const sectorData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of stockPositions) {
      map[s.sector] = (map[s.sector] ?? 0) + s.current;
    }
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [stockPositions]);

  // MF vs Stock allocation
  const allocationData = [
    { name: "Mutual Funds", value: Math.max(mfAgg.current, 0) },
    { name: "Stocks",       value: Math.max(stockAgg.current, 0) },
  ].filter((d) => d.value > 0);

  // Top gainers & losers
  const sorted = [...stockPositions].sort((a, b) => b.pnlPct - a.pnlPct);
  const topGainers = sorted.filter((s) => s.pnl > 0).slice(0, 5);
  const topLosers  = sorted.filter((s) => s.pnl < 0).slice(0, 5).reverse();

  // Sparkline mock (would use real history in production)
  const sparkData = useMemo(() => {
    const base = totalInvested || 100000;
    return Array.from({ length: 30 }, (_, i) => ({
      day: i,
      value: base + (Math.sin(i * 0.5) + i * 0.03) * base * 0.02,
    }));
  }, [totalInvested]);

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            Dashboard
            {loading && <Loader2 className="h-4 w-4 animate-spin text-text-tertiary" />}
          </h1>
          <p className="section-subtitle">Portfolio snapshot across all holdings</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing || isRefreshing}
            className="btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link to="/portfolio" className="btn-primary">
            <Plus className="h-4 w-4" /> Add Stock
          </Link>
        </div>
      </div>

      {/* ── Summary Cards ──────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Total Invested"
          value={formatMoney(totalInvested, currency)}
          icon={<Wallet className="h-4 w-4" />}
          iconColor="text-accent-blue"
          iconBg="bg-accent-blue/10"
        />
        <SummaryCard
          label="Current Value"
          value={formatMoney(totalCurrent, currency)}
          icon={<BarChart2 className="h-4 w-4" />}
          iconColor="text-bse"
          iconBg="bg-bse/10"
        />
        <SummaryCard
          label="Total P&L"
          value={formatMoney(totalPnl, currency)}
          sub={formatPercent(totalPct)}
          tone={totalPnl >= 0 ? "up" : "down"}
          icon={totalPnl >= 0
            ? <ArrowUpRight className="h-4 w-4" />
            : <ArrowDownRight className="h-4 w-4" />}
          iconColor={totalPnl >= 0 ? "text-profit" : "text-loss"}
          iconBg={totalPnl >= 0 ? "bg-profit-bg" : "bg-loss-bg"}
        />
        <SummaryCard
          label="Today's P&L"
          value={formatMoney(todayPnl, currency)}
          sub={`${funds.length + stocks.length} positions`}
          tone={todayPnl >= 0 ? "up" : "down"}
          icon={todayPnl >= 0
            ? <TrendingUp className="h-4 w-4" />
            : <TrendingDown className="h-4 w-4" />}
          iconColor={todayPnl >= 0 ? "text-profit" : "text-loss"}
          iconBg={todayPnl >= 0 ? "bg-profit-bg" : "bg-loss-bg"}
        />
      </div>

      {/* ── Sparkline + Allocation ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Portfolio value trend */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-text-primary">Portfolio Value</h2>
              <p className="text-xs text-text-tertiary mt-0.5">30-day trend (illustrative)</p>
            </div>
            <span className={`chip ${totalPnl >= 0 ? "chip-profit" : "chip-loss"}`}>
              {formatPercent(totalPct)}
            </span>
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparkData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"   stopColor="#3B82F6" stopOpacity={0.3} />
                    <stop offset="95%"  stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" hide />
                <YAxis domain={["auto", "auto"]} hide />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="card px-3 py-2 text-xs">
                        <span className="text-text-primary font-mono">
                          {formatMoney(payload[0].value as number, currency)}
                        </span>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#areaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {/* MF vs Stock breakdown */}
          <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-surface-border">
            <BreakdownMini
              label="Mutual Funds"
              invested={mfAgg.invested}
              current={mfAgg.current}
              pnl={mfAgg.gain}
              pct={mfAgg.gainPct}
              currency={currency}
              color="#3B82F6"
            />
            <BreakdownMini
              label="Stocks"
              invested={stockAgg.invested}
              current={stockAgg.current}
              pnl={stockAgg.pnl}
              pct={stockAgg.pct}
              currency={currency}
              color="#10B981"
            />
          </div>
        </div>

        {/* Allocation donut */}
        <div className="card p-5">
          <h2 className="font-semibold text-text-primary mb-1">Allocation</h2>
          <p className="text-xs text-text-tertiary mb-3">MF vs Stocks</p>
          <div className="h-44">
            {allocationData.length === 0 ? (
              <EmptyChartState message="Add holdings to see allocation" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {allocationData.map((_, i) => (
                      <Cell key={i} fill={SECTOR_COLORS[i % SECTOR_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="card px-3 py-2 text-xs space-y-1">
                          <div className="text-text-secondary">{payload[0].name as string}</div>
                          <div className="text-text-primary font-mono font-medium">
                            {formatMoney(payload[0].value as number, currency)}
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <ul className="space-y-1.5 mt-2">
            {allocationData.map((d, i) => (
              <li key={d.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-text-secondary">
                  <span className="h-2 w-2 rounded-full" style={{ background: SECTOR_COLORS[i] }} />
                  {d.name}
                </span>
                <span className="tabular text-text-primary">
                  {formatMoneyCompact(d.value, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ── Gainers / Losers ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-text-primary flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-profit" />
              Top Gainers
            </h2>
            <Link to="/portfolio" className="text-xs text-accent-blue hover:underline">View all</Link>
          </div>
          {topGainers.length === 0 ? (
            <EmptyListState message="No profitable positions yet" />
          ) : (
            <ul className="space-y-2">
              {topGainers.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-1.5 border-b border-surface-border/50 last:border-0">
                  <div>
                    <div className="font-mono text-sm font-medium text-text-primary">{s.ticker}</div>
                    <div className="text-xs text-text-tertiary">{s.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-sm text-profit font-medium">
                      +{formatMoney(s.pnl, currency)}
                    </div>
                    <div className="chip-profit chip text-xs">{formatPercent(s.pnlPct)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-text-primary flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-loss" />
              Top Losers
            </h2>
            <Link to="/portfolio" className="text-xs text-accent-blue hover:underline">View all</Link>
          </div>
          {topLosers.length === 0 ? (
            <EmptyListState message="No losing positions" />
          ) : (
            <ul className="space-y-2">
              {topLosers.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-1.5 border-b border-surface-border/50 last:border-0">
                  <div>
                    <div className="font-mono text-sm font-medium text-text-primary">{s.ticker}</div>
                    <div className="text-xs text-text-tertiary">{s.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-sm text-loss font-medium">
                      {formatMoney(s.pnl, currency)}
                    </div>
                    <div className="chip-loss chip text-xs">{formatPercent(s.pnlPct)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── Sector Exposure ────────────────────────────────── */}
      {sectorData.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-text-primary">Sector Exposure</h2>
            <span className="text-xs text-text-tertiary">by current value</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sectorData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {sectorData.map((_, i) => (
                      <Cell key={i} fill={SECTOR_COLORS[i % SECTOR_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="card px-3 py-2 text-xs space-y-1">
                          <div className="text-text-secondary">{payload[0].name as string}</div>
                          <div className="text-text-primary font-mono font-medium">
                            {formatMoney(payload[0].value as number, currency)}
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-2">
              {sectorData.slice(0, 8).map((d, i) => {
                const pct = totalCurrent > 0 ? (d.value / totalCurrent) * 100 : 0;
                return (
                  <li key={d.name} className="flex items-center gap-3">
                    <span
                      className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                      style={{ background: SECTOR_COLORS[i % SECTOR_COLORS.length] }}
                    />
                    <span className="flex-1 text-sm text-text-secondary truncate">{d.name}</span>
                    <div className="flex-1 h-1.5 bg-surface-border rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: SECTOR_COLORS[i % SECTOR_COLORS.length],
                        }}
                      />
                    </div>
                    <span className="tabular text-xs text-text-tertiary w-10 text-right">
                      {formatNumber(pct, 1)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* ── Quick links when empty ──────────────────────────── */}
      {stocks.length === 0 && funds.length === 0 && !loading && (
        <div className="card p-8 text-center">
          <div className="h-12 w-12 rounded-card bg-accent-blue/10 grid place-items-center mx-auto mb-4">
            <Wallet className="h-6 w-6 text-accent-blue" />
          </div>
          <h2 className="text-lg font-semibold text-text-primary mb-2">Start building your portfolio</h2>
          <p className="text-text-secondary text-sm mb-6 max-w-md mx-auto">
            Add your NSE/BSE stock holdings or mutual funds to see live P&amp;L, sector exposure, and portfolio analytics.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/portfolio" className="btn-primary">
              <TrendingUp className="h-4 w-4" /> Add Stock Holdings
            </Link>
            <Link to="/mutual-funds" className="btn-secondary">
              <Eye className="h-4 w-4" /> Add Mutual Funds
            </Link>
          </div>
        </div>
      )}

      {/* SEBI disclaimer */}
      <p className="disclaimer text-center">
        Data is for informational purposes only and does not constitute financial advice.
        Consult a SEBI-registered investment advisor before making investment decisions.
      </p>
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────
function SummaryCard({
  label, value, sub, tone, icon, iconColor, iconBg,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "up" | "down";
  icon: React.ReactNode;
  iconColor: string;
  iconBg: string;
}) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-text-tertiary uppercase tracking-wide">{label}</span>
        <span className={`h-8 w-8 rounded-button grid place-items-center ${iconBg} ${iconColor}`}>
          {icon}
        </span>
      </div>
      <div className={`tabular text-xl sm:text-2xl font-semibold ${
        tone === "up" ? "text-profit" : tone === "down" ? "text-loss" : "text-text-primary"
      }`}>
        {value}
      </div>
      {sub && (
        <div className={`text-xs mt-1 ${
          tone === "up" ? "text-profit" : tone === "down" ? "text-loss" : "text-text-secondary"
        }`}>
          {sub}
        </div>
      )}
    </div>
  );
}

function BreakdownMini({
  label, invested, current, pnl, pct, currency, color,
}: {
  label: string; invested: number; current: number; pnl: number; pct: number;
  currency: "INR" | "USD" | "EUR" | "GBP"; color: string;
}) {
  return (
    <div className="rounded-button border border-surface-border p-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
        <span className="text-xs font-medium text-text-secondary">{label}</span>
      </div>
      <div className="space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-text-tertiary">Invested</span>
          <span className="tabular text-text-secondary">{formatMoneyCompact(invested, currency)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-text-tertiary">Current</span>
          <span className="tabular text-text-secondary">{formatMoneyCompact(current, currency)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-text-tertiary">P&L</span>
          <span className={`tabular font-medium ${colorForChange(pnl)}`}>
            {formatMoneyCompact(pnl, currency)} ({formatPercent(pct)})
          </span>
        </div>
      </div>
    </div>
  );
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="h-full flex items-center justify-center text-sm text-text-tertiary">
      {message}
    </div>
  );
}

function EmptyListState({ message }: { message: string }) {
  return (
    <div className="py-6 text-center text-sm text-text-tertiary">{message}</div>
  );
}
