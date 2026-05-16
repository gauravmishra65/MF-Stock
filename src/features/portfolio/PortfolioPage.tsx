import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useStocks } from "../../lib/dataHooks";
import { useHoldings } from "../../lib/holdingsHooks";
import { usePriceStore, useUIStore } from "../../lib/store";
import { fetchQuotes } from "../../lib/market";
import { stockMetrics, exportToCsv } from "../../lib/calculations";
import {
  colorForChange,
  formatMoney,
  formatNumber,
  formatPercent,
} from "../../lib/format";
import StockForm from "../stocks/StockForm";
import type { Exchange, Stock } from "../../types";
import HoldingForm from "./HoldingForm";
import type { Holding } from "../../types";

type Tab = "stocks" | "holdings";

export default function PortfolioPage() {
  const { currency } = useUIStore();
  const stocksHook = useStocks();
  const holdingsHook = useHoldings();
  const { quotes, setQuotes } = usePriceStore();
  const [tab, setTab] = useState<Tab>("stocks");
  const [exchangeFilter, setExchangeFilter] = useState<"ALL" | "NSE" | "BSE">("ALL");
  const [query, setQuery] = useState("");
  const [showStockForm, setShowStockForm] = useState(false);
  const [showHoldingForm, setShowHoldingForm] = useState(false);
  const [editingStock, setEditingStock] = useState<Stock | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const stocks = stocksHook.stocks;
  const holdings = holdingsHook.holdings;

  // Enrich stocks with live prices
  const enrichedStocks = useMemo(() => {
    return stocks.map((s) => {
      const exchange = (s.exchange ?? "NSE") as Exchange;
      const key = `${s.ticker}.${exchange === "NSE" ? "NS" : "BO"}`;
      const liveQuote = quotes[key];
      const currentPrice = liveQuote?.price ?? s.currentPrice;
      const change = liveQuote?.changePercent ?? 0;
      const m = { ...stockMetrics({ ...s, currentPrice }), change };
      return { ...s, currentPrice, metrics: m, exchange };
    });
  }, [stocks, quotes]);

  const filtered = useMemo(() => {
    let list = enrichedStocks;
    if (exchangeFilter !== "ALL") list = list.filter((s) => s.exchange === exchangeFilter);
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((s) =>
        s.ticker.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
      );
    }
    return list;
  }, [enrichedStocks, exchangeFilter, query]);

  const totals = useMemo(() => {
    const invested = filtered.reduce((a, s) => a + s.metrics.invested, 0);
    const current  = filtered.reduce((a, s) => a + s.metrics.current, 0);
    const pnl      = current - invested;
    const pct      = invested === 0 ? 0 : (pnl / invested) * 100;
    return { invested, current, pnl, pct };
  }, [filtered]);

  const handleSaveStock = async (stock: Stock) => {
    setBusy(true);
    setFormError(null);
    const exists = stocks.some((s) => s.id === stock.id);
    const { error } = exists
      ? await stocksHook.updateStock(stock)
      : await stocksHook.addStock(stock);
    setBusy(false);
    if (error) { setFormError(error); return; }
    toast.success(exists ? "Stock updated" : "Stock added");
    setShowStockForm(false);
    setEditingStock(null);
    // Refresh price for new stock
    const freshQuotes = await fetchQuotes([{
      symbol: stock.ticker,
      exchange: (stock.exchange ?? "NSE") as Exchange,
    }]);
    setQuotes(freshQuotes);
  };

  const handleDeleteStock = async (id: string) => {
    if (!confirm("Delete this stock holding?")) return;
    const { error } = await stocksHook.deleteStock(id);
    if (error) toast.error(error);
    else toast.success("Holding deleted");
  };

  const handleSaveHolding = async (h: Omit<Holding, "id" | "userId" | "createdAt">) => {
    setBusy(true);
    const { error } = await holdingsHook.addHolding(h);
    setBusy(false);
    if (error) { toast.error(error); return; }
    toast.success("Transaction added");
    setShowHoldingForm(false);
  };

  const exportCsv = () => {
    exportToCsv(
      filtered.map((s) => ({
        ticker: s.ticker,
        name: s.name,
        exchange: s.exchange,
        sector: s.sector,
        quantity: s.quantity,
        avg_price: s.avgPrice,
        current_price: s.currentPrice,
        invested: s.metrics.invested.toFixed(2),
        current: s.metrics.current.toFixed(2),
        pnl: s.metrics.gain.toFixed(2),
        pnl_pct: s.metrics.gainPct.toFixed(2),
      })),
      `portfolio-${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const loading = stocksHook.loading || holdingsHook.loading;

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            Portfolio
            {loading && <Loader2 className="h-4 w-4 animate-spin text-text-tertiary" />}
          </h1>
          <p className="section-subtitle">Your NSE &amp; BSE stock holdings</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCsv} disabled={stocks.length === 0} className="btn-secondary">
            <Download className="h-4 w-4" /> Export
          </button>
          <button
            onClick={() => { setEditingStock(null); setFormError(null); setShowStockForm(true); }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" /> Add Holding
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-surface-border">
        {(["stocks", "holdings"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-accent-blue text-accent-blue"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            {t === "stocks" ? `Stock Positions (${stocks.length})` : `Transaction Log (${holdings.length})`}
          </button>
        ))}
      </div>

      {tab === "stocks" && (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
              <input
                className="input pl-9"
                placeholder="Search symbol or company…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex gap-1">
              {(["ALL", "NSE", "BSE"] as const).map((ex) => (
                <button
                  key={ex}
                  onClick={() => setExchangeFilter(ex)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-button border transition-colors ${
                    exchangeFilter === ex
                      ? ex === "NSE" ? "bg-nse/10 text-nse border-nse/30"
                        : ex === "BSE" ? "bg-bse/10 text-bse border-bse/30"
                        : "bg-accent-blue/10 text-accent-blue border-accent-blue/30"
                      : "border-surface-border text-text-secondary hover:border-text-tertiary"
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {/* Holdings Table */}
          <div className="card overflow-hidden">
            {filtered.length === 0 && !loading ? (
              <div className="p-12 text-center">
                <TrendingUp className="h-8 w-8 text-text-tertiary mx-auto mb-3" />
                <p className="text-text-secondary font-medium mb-1">No holdings found</p>
                <p className="text-text-tertiary text-sm mb-4">
                  {query ? "Try a different search term" : "Add your first stock to start tracking"}
                </p>
                {!query && (
                  <button
                    onClick={() => setShowStockForm(true)}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" /> Add Stock
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Avg Price</th>
                      <th className="text-right">Current</th>
                      <th className="text-right">Invested</th>
                      <th className="text-right">Value</th>
                      <th className="text-right">P&L</th>
                      <th className="text-right">Day %</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <div className="flex items-center gap-2">
                            <div>
                              <div className="font-mono font-semibold text-text-primary text-sm">
                                {s.ticker}
                              </div>
                              <div className="text-xs text-text-tertiary flex items-center gap-1.5">
                                <span>{s.name}</span>
                                <span className={`chip ${s.exchange === "NSE" ? "chip-nse" : "chip-bse"} py-0`}>
                                  {s.exchange}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="text-right tabular text-sm">{formatNumber(s.quantity, 0)}</td>
                        <td className="text-right tabular text-sm">{formatNumber(s.avgPrice)}</td>
                        <td className="text-right tabular text-sm">{formatNumber(s.currentPrice)}</td>
                        <td className="text-right tabular text-sm text-text-secondary">
                          {formatMoney(s.metrics.invested, currency)}
                        </td>
                        <td className="text-right tabular text-sm">
                          {formatMoney(s.metrics.current, currency)}
                        </td>
                        <td className={`text-right tabular text-sm ${colorForChange(s.metrics.gain)}`}>
                          <div>{formatMoney(s.metrics.gain, currency)}</div>
                          <div className="text-xs">{formatPercent(s.metrics.gainPct)}</div>
                        </td>
                        <td className={`text-right tabular text-xs ${colorForChange(s.metrics.change ?? 0)}`}>
                          {formatPercent(s.metrics.change ?? 0)}
                        </td>
                        <td className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              to={`/research/${s.exchange ?? "NSE"}/${s.ticker}`}
                              className="btn-ghost !p-1.5"
                              title="Research"
                            >
                              <Search className="h-3.5 w-3.5" />
                            </Link>
                            <button
                              onClick={() => { setEditingStock(s); setShowStockForm(true); }}
                              className="btn-ghost !p-1.5"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteStock(s.id)}
                              className="btn-danger !p-1.5"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Totals Footer */}
          {filtered.length > 0 && (
            <div className="card p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Total Invested", value: formatMoney(totals.invested, currency), color: "" },
                { label: "Current Value",  value: formatMoney(totals.current, currency),  color: "" },
                { label: "Total P&L",      value: formatMoney(totals.pnl, currency),      color: colorForChange(totals.pnl) },
                { label: "Return %",       value: formatPercent(totals.pct),              color: colorForChange(totals.pct) },
              ].map((item) => (
                <div key={item.label}>
                  <div className="text-xs text-text-tertiary mb-1">{item.label}</div>
                  <div className={`tabular font-semibold text-sm ${item.color || "text-text-primary"}`}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "holdings" && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-surface-border flex items-center justify-between">
            <h3 className="font-medium text-text-primary">Transaction History</h3>
            <button onClick={() => setShowHoldingForm(true)} className="btn-primary text-xs">
              <Plus className="h-3.5 w-3.5" /> Log Transaction
            </button>
          </div>
          {holdings.length === 0 ? (
            <div className="p-12 text-center text-text-secondary text-sm">
              No transactions logged yet. Use Log Transaction to record BUY/SELL history.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Type</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Price</th>
                    <th>Date</th>
                    <th>Broker</th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map((h) => (
                    <tr key={h.id}>
                      <td>
                        <div className="font-mono text-sm font-medium text-text-primary">{h.symbol}</div>
                        <div className="text-xs text-text-tertiary">{h.companyName}</div>
                      </td>
                      <td>
                        <span className={`chip ${h.transactionType === "BUY" ? "chip-profit" : "chip-loss"}`}>
                          {h.transactionType}
                        </span>
                      </td>
                      <td className="text-right tabular">{formatNumber(h.quantity, 0)}</td>
                      <td className="text-right tabular">{formatNumber(h.buyPrice)}</td>
                      <td className="text-text-secondary text-sm">{h.buyDate}</td>
                      <td className="text-text-tertiary text-sm">{h.broker ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Stock Form Modal */}
      {showStockForm && (
        <StockForm
          initial={editingStock}
          busy={busy}
          error={formError}
          onCancel={() => { setShowStockForm(false); setEditingStock(null); setFormError(null); }}
          onSave={handleSaveStock}
        />
      )}

      {/* Holding Form Modal */}
      {showHoldingForm && (
        <HoldingForm
          busy={busy}
          onCancel={() => setShowHoldingForm(false)}
          onSave={handleSaveHolding}
        />
      )}
    </div>
  );
}
