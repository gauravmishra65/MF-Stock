import type { Currency } from "../types";

// ── Currency formatting ──────────────────────────────────────
const CURRENCY_LOCALES: Record<Currency, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "en-DE",
  GBP: "en-GB",
};

export function formatMoney(amount: number, currency: Currency = "INR"): string {
  if (!isFinite(amount)) return "—";
  return new Intl.NumberFormat(CURRENCY_LOCALES[currency], {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatMoneyCompact(amount: number, currency: Currency = "INR"): string {
  if (!isFinite(amount)) return "—";
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const symbol = currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : "£";

  if (abs >= 1_00_00_000) {
    return `${sign}${symbol}${(abs / 1_00_00_000).toFixed(2)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}${symbol}${(abs / 1_00_000).toFixed(2)}L`;
  }
  if (abs >= 1_000) {
    return `${sign}${symbol}${(abs / 1_000).toFixed(1)}K`;
  }
  return formatMoney(amount, currency);
}

export function formatPercent(value: number, digits = 2): string {
  if (!isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function formatNumber(value: number, digits = 2): string {
  if (!isFinite(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatVolume(vol: number): string {
  if (!isFinite(vol)) return "—";
  if (vol >= 1_00_00_000) return `${(vol / 1_00_00_000).toFixed(2)}Cr`;
  if (vol >= 1_00_000)    return `${(vol / 1_00_000).toFixed(2)}L`;
  if (vol >= 1_000)       return `${(vol / 1_000).toFixed(1)}K`;
  return vol.toString();
}

export function formatMarketCap(cap?: number, currency: Currency = "INR"): string {
  if (!cap || !isFinite(cap)) return "—";
  const inr = currency === "INR" ? cap / 83 : cap; // rough USD→INR
  return formatMoneyCompact(inr, currency);
}

// ── Color utilities ──────────────────────────────────────────
export function colorForChange(value: number): string {
  if (value > 0) return "text-profit";
  if (value < 0) return "text-loss";
  return "text-text-secondary";
}

export function bgColorForChange(value: number): string {
  if (value > 0) return "bg-profit-bg text-profit";
  if (value < 0) return "bg-loss-bg text-loss";
  return "bg-surface-border text-text-secondary";
}

// ── Date helpers ─────────────────────────────────────────────
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateIST(isoOrMs?: string | number): string {
  const d = isoOrMs ? new Date(isoOrMs) : new Date();
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysBetween(d1: string, d2: string = new Date().toISOString().slice(0, 10)): number {
  const ms = new Date(d2).getTime() - new Date(d1).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

export function getFinancialYear(dateStr: string): string {
  const d = new Date(dateStr);
  const month = d.getMonth(); // 0=Jan
  const year  = d.getFullYear();
  // Indian FY: April to March
  const startYear = month >= 3 ? year : year - 1;
  return `FY ${startYear}-${(startYear + 1).toString().slice(2)}`;
}

// ── Misc ─────────────────────────────────────────────────────
export function abbreviate(text: string, maxLen = 20): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
