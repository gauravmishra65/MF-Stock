import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Download, Loader2, Pencil, Plus, Trash2, TrendingUp } from "lucide-react";
import StatCard from "../../components/StatCard";
import EmptyState from "../../components/EmptyState";
import type { Currency, Stock } from "../../types";
import {
  aggregate,
  exportToCsv,
  groupBy,
  stockMetrics,
} from "../../lib/calculations";
import { colorForChange, formatMoney, formatNumber, formatPercent } from "../../lib/format";
import StockForm from "./StockForm";
import type { StocksHook } from "../../lib/dataHooks";

interface Props {
  stocks: StocksHook;
  currency: Currency;
}

const SECTOR_COLORS = [
  "#7c3aed",
  "#2e72f5",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#0891b2",
  "#db2777",
  "#84cc16",
  "#f97316",
];

export default function StocksPage({ stocks: hook, currency }: Props) {
  const { stocks, loading, error, addStock, updateStock, deleteStock } = hook;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Stock | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const totals = aggregate(stocks, stockMetrics);
  const winners = stocks.filter((s) => stockMetrics(s).gain > 0).length;
  const losers = stocks.filter((s) => stockMetrics(s).gain < 0).length;

  const bySector = useMemo(
    () => groupBy(stocks, (s) => s.sector, stockMetrics),
    [stocks]
  );

  const handleSave = async (stock: Stock) => {
    setBusy(true);
    setFormError(null);
    const exists = stocks.some((s) => s.id === stock.id);
    const { error } = exists ? await updateStock(stock) : await addStock(stock);
    setBusy(false);
    if (error) {
      setFormError(error);
      return;
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this stock holding?")) return;
    await deleteStock(id);
  };

  const exportCsv = () => {
    exportToCsv(
      stocks.map((s) => {
        const m = stockMetrics(s);
        return {
          ticker: s.ticker,
          name: s.name,
          sector: s.sector,
          quantity: s.quantity,
          avg_price: s.avgPrice,
          current_price: s.currentPrice,
          invested: m.invested.toFixed(2),
          current: m.current.toFixed(2),
          pnl: m.gain.toFixed(2),
          pnl_pct: m.gainPct.toFixed(2),
          purchase_date: s.purchaseDate,
        };
      }),
      `stocks-${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900 dark:text-ink-50 flex items-center gap-2">
            Stocks
            {loading && <Loader2 className="h-4 w-4 animate-spin text-ink-400" />}
          </h1>
          <p className="text-sm text-ink-500 dark:text-ink-300 mt-0.5">
            Track equity positions, sector exposure, and P&amp;L.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCsv} className="btn-secondary" disabled={stocks.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <button
            onClick={() => {
              setEditing(null);
              setFormError(null);
              setShowForm(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" /> Add Stock
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200 text-sm p-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Invested" value={formatMoney(totals.invested, currency)} />
        <StatCard label="Current Value" value={formatMoney(totals.current, currency)} />
        <StatCard
          label="P&L"
          value={formatMoney(totals.gain, currency)}
          hint={<span className={colorForChange(totals.gain)}>{formatPercent(totals.gainPct)}</span>}
          tone={totals.gain >= 0 ? "positive" : "negative"}
        />
        <StatCard
          label="Winners / Losers"
          value={`${winners} / ${losers}`}
          hint={`${stocks.length} positions`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-ink-900 dark:text-ink-50">Holdings</h2>
            <span className="text-xs text-ink-500 dark:text-ink-300">
              {stocks.length} {stocks.length === 1 ? "position" : "positions"}
            </span>
          </div>

          {stocks.length === 0 && !loading ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" />}
              title="No stocks yet"
              description="Add your first stock to start tracking returns and exposure."
              action={
                <button onClick={() => setShowForm(true)} className="btn-primary">
                  <Plus className="h-4 w-4" /> Add Stock
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto -mx-5">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-ink-500 dark:text-ink-300">
                    <th className="px-5 py-2 font-medium">Ticker</th>
                    <th className="px-3 py-2 font-medium text-right">Qty</th>
                    <th className="px-3 py-2 font-medium text-right">Avg Price</th>
                    <th className="px-3 py-2 font-medium text-right">Current</th>
                    <th className="px-3 py-2 font-medium text-right">Value</th>
                    <th className="px-3 py-2 font-medium text-right">P&L</th>
                    <th className="px-5 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 dark:divide-ink-700">
                  {stocks.map((s) => {
                    const m = stockMetrics(s);
                    return (
                      <tr key={s.id} className="hover:bg-ink-50/60 dark:hover:bg-ink-700/40">
                        <td className="px-5 py-3">
                          <div className="font-mono font-semibold text-ink-900 dark:text-ink-50">
                            {s.ticker}
                          </div>
                          <div className="text-xs text-ink-500 dark:text-ink-300">
                            <span>{s.name}</span>
                            <span className="ml-1.5 chip bg-ink-100 text-ink-600 dark:bg-ink-700 dark:text-ink-200">
                              {s.sector}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(s.quantity, 0)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(s.avgPrice)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(s.currentPrice)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatMoney(m.current, currency)}</td>
                        <td className={`px-3 py-3 text-right tabular ${colorForChange(m.gain)}`}>
                          {formatMoney(m.gain, currency)}
                          <div className="text-xs">{formatPercent(m.gainPct)}</div>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setEditing(s);
                              setFormError(null);
                              setShowForm(true);
                            }}
                            className="btn-ghost !p-1.5"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="btn-danger !p-1.5"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-ink-900 dark:text-ink-50 mb-2">Sector Exposure</h2>
          <div className="h-56">
            {bySector.length === 0 ? (
              <div className="h-full grid place-items-center text-sm text-ink-500 dark:text-ink-300">
                Add stocks to see sectors
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={bySector.map((c) => ({ name: c.key, value: c.metrics.current }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {bySector.map((_, i) => (
                      <Cell key={i} fill={SECTOR_COLORS[i % SECTOR_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: number) => formatMoney(v, currency)}
                    contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <ul className="mt-3 space-y-1.5 text-sm">
            {bySector.map((c, i) => (
              <li key={c.key} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: SECTOR_COLORS[i % SECTOR_COLORS.length] }}
                  />
                  <span className="text-ink-700 dark:text-ink-200">{c.key}</span>
                </span>
                <span className="tabular text-ink-700 dark:text-ink-200">
                  {formatMoney(c.metrics.current, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {showForm && (
        <StockForm
          initial={editing}
          busy={busy}
          error={formError}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
            setFormError(null);
          }}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
