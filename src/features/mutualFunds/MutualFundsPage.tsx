import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  Download,
  Loader2,
  Pencil,
  PieChart as PieIcon,
  Plus,
  Trash2,
} from "lucide-react";
import StatCard from "../../components/StatCard";
import EmptyState from "../../components/EmptyState";
import type { Currency, MutualFund } from "../../types";
import {
  aggregate,
  exportToCsv,
  fundMetrics,
  groupBy,
} from "../../lib/calculations";
import { colorForChange, formatMoney, formatNumber, formatPercent } from "../../lib/format";
import FundForm from "./FundForm";
import type { FundsHook } from "../../lib/dataHooks";

interface Props {
  funds: FundsHook;
  currency: Currency;
}

const CATEGORY_COLORS = ["#2e72f5", "#10b981", "#f59e0b", "#ef4444", "#7c3aed", "#0891b2"];

export default function MutualFundsPage({ funds: hook, currency }: Props) {
  const { funds, loading, error, addFund, updateFund, deleteFund } = hook;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MutualFund | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const totals = aggregate(funds, fundMetrics);
  const sipTotal = funds.reduce((acc, f) => acc + (f.sipMonthly ?? 0), 0);
  const byCategory = useMemo(
    () => groupBy(funds, (f) => f.category, fundMetrics),
    [funds]
  );

  const handleSave = async (fund: MutualFund) => {
    setBusy(true);
    setFormError(null);
    const exists = funds.some((f) => f.id === fund.id);
    const { error } = exists ? await updateFund(fund) : await addFund(fund);
    setBusy(false);
    if (error) {
      setFormError(error);
      return;
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this fund holding?")) return;
    await deleteFund(id);
  };

  const exportCsv = () => {
    exportToCsv(
      funds.map((f) => {
        const m = fundMetrics(f);
        return {
          name: f.name,
          category: f.category,
          units: f.units,
          avg_nav: f.avgNav,
          current_nav: f.currentNav,
          invested: m.invested.toFixed(2),
          current: m.current.toFixed(2),
          pnl: m.gain.toFixed(2),
          pnl_pct: m.gainPct.toFixed(2),
          purchase_date: f.purchaseDate,
          sip_monthly: f.sipMonthly ?? "",
        };
      }),
      `mutual-funds-${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900 dark:text-ink-50 flex items-center gap-2">
            Mutual Funds
            {loading && <Loader2 className="h-4 w-4 animate-spin text-ink-400" />}
          </h1>
          <p className="text-sm text-ink-500 dark:text-ink-300 mt-0.5">
            Track NAV, units, SIPs and returns by category.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCsv} className="btn-secondary" disabled={funds.length === 0}>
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
            <Plus className="h-4 w-4" /> Add Fund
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
          label="Monthly SIP"
          value={formatMoney(sipTotal, currency)}
          hint={`Across ${funds.filter((f) => f.sipMonthly).length} funds`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-ink-900 dark:text-ink-50">Holdings</h2>
            <span className="text-xs text-ink-500 dark:text-ink-300">
              {funds.length} {funds.length === 1 ? "fund" : "funds"}
            </span>
          </div>

          {funds.length === 0 && !loading ? (
            <EmptyState
              icon={<PieIcon className="h-5 w-5" />}
              title="No mutual funds yet"
              description="Add your first fund to start tracking NAV and returns."
              action={
                <button onClick={() => setShowForm(true)} className="btn-primary">
                  <Plus className="h-4 w-4" /> Add Fund
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto -mx-5">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-ink-500 dark:text-ink-300">
                    <th className="px-5 py-2 font-medium">Fund</th>
                    <th className="px-3 py-2 font-medium text-right">Units</th>
                    <th className="px-3 py-2 font-medium text-right">Avg NAV</th>
                    <th className="px-3 py-2 font-medium text-right">Current NAV</th>
                    <th className="px-3 py-2 font-medium text-right">Current</th>
                    <th className="px-3 py-2 font-medium text-right">P&L</th>
                    <th className="px-5 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 dark:divide-ink-700">
                  {funds.map((f) => {
                    const m = fundMetrics(f);
                    return (
                      <tr key={f.id} className="hover:bg-ink-50/60 dark:hover:bg-ink-700/40">
                        <td className="px-5 py-3">
                          <div className="font-medium text-ink-900 dark:text-ink-50">{f.name}</div>
                          <div className="text-xs text-ink-500 dark:text-ink-300">
                            <span className="chip bg-ink-100 text-ink-600 dark:bg-ink-700 dark:text-ink-200">
                              {f.category}
                            </span>
                            {f.sipMonthly ? (
                              <span className="ml-1.5 text-ink-500 dark:text-ink-300">
                                · SIP {formatMoney(f.sipMonthly, currency)}/mo
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(f.units, 3)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(f.avgNav)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatNumber(f.currentNav)}</td>
                        <td className="px-3 py-3 text-right tabular">{formatMoney(m.current, currency)}</td>
                        <td className={`px-3 py-3 text-right tabular ${colorForChange(m.gain)}`}>
                          {formatMoney(m.gain, currency)}
                          <div className="text-xs">{formatPercent(m.gainPct)}</div>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setEditing(f);
                              setFormError(null);
                              setShowForm(true);
                            }}
                            className="btn-ghost !p-1.5"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(f.id)}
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
          <h2 className="font-semibold text-ink-900 dark:text-ink-50 mb-2">By Category</h2>
          <div className="h-56">
            {byCategory.length === 0 ? (
              <div className="h-full grid place-items-center text-sm text-ink-500 dark:text-ink-300">
                Add funds to see breakdown
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byCategory.map((c) => ({ name: c.key, value: c.metrics.current }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {byCategory.map((_, i) => (
                      <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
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
            {byCategory.map((c, i) => (
              <li key={c.key} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }}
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
        <FundForm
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
