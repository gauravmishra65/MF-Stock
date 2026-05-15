import type { MutualFund, Stock } from "../types";

export interface HoldingMetrics {
  invested: number;
  current: number;
  gain: number;
  gainPct: number;
}

export function fundMetrics(f: MutualFund): HoldingMetrics {
  const invested = f.units * f.avgNav;
  const current = f.units * f.currentNav;
  const gain = current - invested;
  const gainPct = invested === 0 ? 0 : (gain / invested) * 100;
  return { invested, current, gain, gainPct };
}

export function stockMetrics(s: Stock): HoldingMetrics {
  const invested = s.quantity * s.avgPrice;
  const current = s.quantity * s.currentPrice;
  const gain = current - invested;
  const gainPct = invested === 0 ? 0 : (gain / invested) * 100;
  return { invested, current, gain, gainPct };
}

export function aggregate<T>(
  items: T[],
  toMetrics: (item: T) => HoldingMetrics
): HoldingMetrics {
  const totals = items.reduce(
    (acc, item) => {
      const m = toMetrics(item);
      acc.invested += m.invested;
      acc.current += m.current;
      return acc;
    },
    { invested: 0, current: 0 }
  );
  const gain = totals.current - totals.invested;
  const gainPct = totals.invested === 0 ? 0 : (gain / totals.invested) * 100;
  return { invested: totals.invested, current: totals.current, gain, gainPct };
}

export function groupBy<T, K extends string>(
  items: T[],
  keyOf: (item: T) => K,
  toMetrics: (item: T) => HoldingMetrics
): Array<{ key: K; metrics: HoldingMetrics }> {
  const map = new Map<K, HoldingMetrics>();
  for (const item of items) {
    const k = keyOf(item);
    const m = toMetrics(item);
    const prev = map.get(k) ?? { invested: 0, current: 0, gain: 0, gainPct: 0 };
    const invested = prev.invested + m.invested;
    const current = prev.current + m.current;
    const gain = current - invested;
    const gainPct = invested === 0 ? 0 : (gain / invested) * 100;
    map.set(k, { invested, current, gain, gainPct });
  }
  return Array.from(map.entries()).map(([key, metrics]) => ({ key, metrics }));
}

export function exportToCsv(rows: Array<Record<string, unknown>>, filename: string) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
