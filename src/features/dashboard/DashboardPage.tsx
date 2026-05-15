import {
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  PieChart as PieIcon,
  TrendingUp,
  Wallet,
  CircleDollarSign,
} from "lucide-react";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { Link } from "react-router-dom";
import StatCard from "../../components/StatCard";
import type { Currency, MutualFund, Stock } from "../../types";
import {
  aggregate,
  fundMetrics,
  stockMetrics,
} from "../../lib/calculations";
import { colorForChange, formatMoney, formatPercent } from "../../lib/format";

interface Props {
  funds: MutualFund[];
  stocks: Stock[];
  currency: Currency;
  loading: boolean;
}

const PIE_COLORS = ["#2e72f5", "#7c3aed", "#10b981", "#f59e0b", "#ef4444"];

export default function DashboardPage({ funds, stocks, currency, loading }: Props) {
  const mfAgg = aggregate(funds, fundMetrics);
  const stockAgg = aggregate(stocks, stockMetrics);

  const totalInvested = mfAgg.invested + stockAgg.invested;
  const totalCurrent = mfAgg.current + stockAgg.current;
  const totalGain = totalCurrent - totalInvested;
  const totalGainPct = totalInvested === 0 ? 0 : (totalGain / totalInvested) * 100;

  const allocation = [
    { name: "Mutual Funds", value: Math.max(mfAgg.current, 0) },
    { name: "Stocks", value: Math.max(stockAgg.current, 0) },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900 dark:text-ink-50 flex items-center gap-2">
            Dashboard
            {loading && <Loader2 className="h-4 w-4 animate-spin text-ink-400" />}
          </h1>
          <p className="text-sm text-ink-500 dark:text-ink-300 mt-0.5">
            A combined snapshot across mutual funds and stocks.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/mutual-funds" className="btn-secondary">
            <PieIcon className="h-4 w-4" /> Manage MFs
          </Link>
          <Link to="/stocks" className="btn-primary">
            <TrendingUp className="h-4 w-4" /> Manage Stocks
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Invested"
          value={formatMoney(totalInvested, currency)}
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Current Value"
          value={formatMoney(totalCurrent, currency)}
          icon={<CircleDollarSign className="h-4 w-4" />}
        />
        <StatCard
          label="Total P&L"
          value={formatMoney(totalGain, currency)}
          hint={
            <span className={colorForChange(totalGain)}>
              {totalGain >= 0 ? (
                <ArrowUpRight className="inline h-4 w-4" />
              ) : (
                <ArrowDownRight className="inline h-4 w-4" />
              )}{" "}
              {formatPercent(totalGainPct)}
            </span>
          }
          tone={totalGain >= 0 ? "positive" : "negative"}
        />
        <StatCard
          label="Holdings"
          value={`${funds.length + stocks.length}`}
          hint={
            <span>
              {funds.length} funds · {stocks.length} stocks
            </span>
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-ink-900 dark:text-ink-50">
              Breakdown
            </h2>
            <span className="text-xs text-ink-500 dark:text-ink-300">
              MF vs. Stocks at current value
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BreakdownRow
              title="Mutual Funds"
              invested={mfAgg.invested}
              current={mfAgg.current}
              gain={mfAgg.gain}
              gainPct={mfAgg.gainPct}
              currency={currency}
              accent="#2e72f5"
            />
            <BreakdownRow
              title="Stocks"
              invested={stockAgg.invested}
              current={stockAgg.current}
              gain={stockAgg.gain}
              gainPct={stockAgg.gainPct}
              currency={currency}
              accent="#7c3aed"
            />
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-ink-900 dark:text-ink-50 mb-2">
            Allocation
          </h2>
          <div className="h-56">
            {allocation.length === 0 ? (
              <div className="h-full grid place-items-center text-sm text-ink-500 dark:text-ink-300">
                Add holdings to see allocation
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocation}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {allocation.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: number) => formatMoney(v, currency)}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid #e5e7eb",
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface BreakdownProps {
  title: string;
  invested: number;
  current: number;
  gain: number;
  gainPct: number;
  currency: Currency;
  accent: string;
}

function BreakdownRow({
  title,
  invested,
  current,
  gain,
  gainPct,
  currency,
  accent,
}: BreakdownProps) {
  return (
    <div className="rounded-lg border border-ink-100 dark:border-ink-700 p-4">
      <div className="flex items-center gap-2 mb-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: accent }}
        />
        <span className="font-medium text-ink-900 dark:text-ink-50">{title}</span>
      </div>
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
        <dt className="text-ink-500 dark:text-ink-300">Invested</dt>
        <dd className="text-right tabular">{formatMoney(invested, currency)}</dd>
        <dt className="text-ink-500 dark:text-ink-300">Current</dt>
        <dd className="text-right tabular">{formatMoney(current, currency)}</dd>
        <dt className="text-ink-500 dark:text-ink-300">P&L</dt>
        <dd className={`text-right tabular ${colorForChange(gain)}`}>
          {formatMoney(gain, currency)}{" "}
          <span className="text-xs">({formatPercent(gainPct)})</span>
        </dd>
      </dl>
    </div>
  );
}
