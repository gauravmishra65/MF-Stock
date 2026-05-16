// ============================================================
// Market Data Service — Yahoo Finance API (CORS-friendly)
// Primary: https://query1.finance.yahoo.com/v7/finance/quote
// Symbols: RELIANCE.NS (NSE), RELIANCE.BO (BSE)
//
// DECISION: Yahoo Finance used as primary source because:
//   1. No API key required (free)
//   2. Works directly from browser (CORS-friendly)
//   3. Covers all NSE (.NS) and BSE (.BO) symbols
//   4. Production upgrade path: Supabase Edge Function proxy
// ============================================================

import type { Exchange, MarketIndex, OHLCVCandle, Quote } from "../types";

// ── Symbol suffix mapping ────────────────────────────────────
export function toYahooSymbol(symbol: string, exchange: Exchange): string {
  const clean = symbol.toUpperCase().replace(/\.NS$|\.BO$/i, "");
  return exchange === "NSE" ? `${clean}.NS` : `${clean}.BO`;
}

export function fromYahooSymbol(yahooSymbol: string): { symbol: string; exchange: Exchange } {
  if (yahooSymbol.endsWith(".NS")) {
    return { symbol: yahooSymbol.replace(".NS", ""), exchange: "NSE" };
  }
  if (yahooSymbol.endsWith(".BO")) {
    return { symbol: yahooSymbol.replace(".BO", ""), exchange: "BSE" };
  }
  return { symbol: yahooSymbol, exchange: "NSE" };
}

// ── In-memory cache with 15-second TTL ──────────────────────
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const quoteCache = new Map<string, CacheEntry<Quote>>();
const historyCache = new Map<string, CacheEntry<OHLCVCandle[]>>();

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (entry && Date.now() < entry.expiresAt) return entry.data;
  cache.delete(key);
  return null;
}

function setCache<T>(cache: Map<string, CacheEntry<T>>, key: string, data: T, ttlMs = 15_000) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// ── CORS proxy for Yahoo Finance (browser-safe) ─────────────
// Yahoo Finance v7 quote endpoint works from browser without proxy in most cases.
// If CORS blocks in production, replace BASE_URL with a Supabase Edge Function URL.
const YF_BASE = "https://query1.finance.yahoo.com/v7/finance/quote";
const YF_CHART = "https://query1.finance.yahoo.com/v8/finance/chart";

// ── Fetch live quotes for multiple symbols ───────────────────
export async function fetchQuotes(
  symbols: Array<{ symbol: string; exchange: Exchange }>
): Promise<Quote[]> {
  if (symbols.length === 0) return [];

  const yahooSymbols = symbols.map((s) => toYahooSymbol(s.symbol, s.exchange));

  // Check cache first
  const cached: Quote[] = [];
  const uncached: string[] = [];

  for (const ys of yahooSymbols) {
    const c = getCached(quoteCache, ys);
    if (c) cached.push(c);
    else uncached.push(ys);
  }

  if (uncached.length === 0) return cached;

  try {
    const url = `${YF_BASE}?symbols=${encodeURIComponent(uncached.join(","))}&fields=regularMarketPrice,regularMarketChange,regularMarketChangePercent,regularMarketOpen,regularMarketDayHigh,regularMarketDayLow,regularMarketPreviousClose,regularMarketVolume,marketCap,trailingPE,epsTrailingTwelveMonths,fiftyTwoWeekHigh,fiftyTwoWeekLow,shortName,longName`;

    const res = await fetch(url, {
      headers: { "Accept": "application/json" },
    });

    if (!res.ok) throw new Error(`Yahoo Finance API error: ${res.status}`);

    const json = await res.json() as {
      quoteResponse: {
        result: Array<Record<string, unknown>>;
        error: unknown;
      };
    };

    const results: Quote[] = [];

    for (const raw of json.quoteResponse?.result ?? []) {
      const ys = raw.symbol as string;
      const { symbol, exchange } = fromYahooSymbol(ys);

      const quote: Quote = {
        symbol,
        exchange,
        companyName: (raw.longName ?? raw.shortName ?? symbol) as string,
        price:           (raw.regularMarketPrice as number) ?? 0,
        change:          (raw.regularMarketChange as number) ?? 0,
        changePercent:   (raw.regularMarketChangePercent as number) ?? 0,
        open:            (raw.regularMarketOpen as number) ?? 0,
        high:            (raw.regularMarketDayHigh as number) ?? 0,
        low:             (raw.regularMarketDayLow as number) ?? 0,
        previousClose:   (raw.regularMarketPreviousClose as number) ?? 0,
        volume:          (raw.regularMarketVolume as number) ?? 0,
        marketCap:       raw.marketCap as number | undefined,
        pe:              raw.trailingPE as number | undefined,
        eps:             raw.epsTrailingTwelveMonths as number | undefined,
        weekHigh52:      raw.fiftyTwoWeekHigh as number | undefined,
        weekLow52:       raw.fiftyTwoWeekLow as number | undefined,
        updatedAt:       new Date().toISOString(),
      };

      setCache(quoteCache, ys, quote);
      results.push(quote);
    }

    return [...cached, ...results];
  } catch (err) {
    console.error("[market] fetchQuotes failed:", err);
    return cached; // return what we have cached
  }
}

// ── Fetch single quote ───────────────────────────────────────
export async function fetchQuote(symbol: string, exchange: Exchange): Promise<Quote | null> {
  const results = await fetchQuotes([{ symbol, exchange }]);
  return results[0] ?? null;
}

// ── Fetch OHLCV history ──────────────────────────────────────
export async function fetchHistory(
  symbol: string,
  exchange: Exchange,
  range: "1d" | "5d" | "1mo" | "3mo" | "6mo" | "1y" | "5y" = "1y",
  interval: "1m" | "5m" | "15m" | "1d" | "1wk" | "1mo" = "1d"
): Promise<OHLCVCandle[]> {
  const ys = toYahooSymbol(symbol, exchange);
  const cacheKey = `${ys}-${range}-${interval}`;

  const cached = getCached(historyCache, cacheKey);
  if (cached) return cached;

  try {
    const url = `${YF_CHART}/${encodeURIComponent(ys)}?range=${range}&interval=${interval}&includePrePost=false`;
    const res = await fetch(url, { headers: { "Accept": "application/json" } });

    if (!res.ok) throw new Error(`Yahoo Finance chart API error: ${res.status}`);

    const json = await res.json() as {
      chart: {
        result: Array<{
          timestamp: number[];
          indicators: {
            quote: Array<{
              open: number[];
              high: number[];
              low: number[];
              close: number[];
              volume: number[];
            }>;
          };
        }>;
        error: unknown;
      };
    };

    const result = json.chart?.result?.[0];
    if (!result) return [];

    const timestamps = result.timestamp;
    const quote = result.indicators.quote[0];

    const candles: OHLCVCandle[] = timestamps.map((ts, i) => ({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      open:   quote.open[i]   ?? 0,
      high:   quote.high[i]   ?? 0,
      low:    quote.low[i]    ?? 0,
      close:  quote.close[i]  ?? 0,
      volume: quote.volume[i] ?? 0,
    })).filter((c) => c.close > 0);

    const ttl = range === "1d" ? 60_000 : 5 * 60_000;
    setCache(historyCache, cacheKey, candles, ttl);
    return candles;
  } catch (err) {
    console.error("[market] fetchHistory failed:", err);
    return [];
  }
}

// ── Market indices ───────────────────────────────────────────
const INDEX_SYMBOLS = [
  { name: "NIFTY 50",       symbol: "^NSEI",   exchange: "NSE" as Exchange },
  { name: "SENSEX",         symbol: "^BSESN",  exchange: "BSE" as Exchange },
  { name: "NIFTY BANK",     symbol: "^NSEBANK",exchange: "NSE" as Exchange },
  { name: "NIFTY IT",       symbol: "^CNXIT",  exchange: "NSE" as Exchange },
  { name: "NIFTY MIDCAP",   symbol: "NIFTY_MIDCAP_100.NS", exchange: "NSE" as Exchange },
];

export async function fetchIndices(): Promise<MarketIndex[]> {
  try {
    const yahooSymbols = INDEX_SYMBOLS.map((i) => i.symbol);
    const url = `${YF_BASE}?symbols=${encodeURIComponent(yahooSymbols.join(","))}`;
    const res = await fetch(url, { headers: { "Accept": "application/json" } });

    if (!res.ok) throw new Error(`Yahoo Finance API error: ${res.status}`);

    const json = await res.json() as {
      quoteResponse: { result: Array<Record<string, unknown>> };
    };

    const results: MarketIndex[] = [];

    for (const raw of json.quoteResponse?.result ?? []) {
      const ys = raw.symbol as string;
      const meta = INDEX_SYMBOLS.find((i) => i.symbol === ys);
      if (!meta) continue;

      results.push({
        name:          meta.name,
        symbol:        ys,
        exchange:      meta.exchange,
        lastPrice:     (raw.regularMarketPrice as number) ?? 0,
        change:        (raw.regularMarketChange as number) ?? 0,
        changePercent: (raw.regularMarketChangePercent as number) ?? 0,
        open:          raw.regularMarketOpen as number | undefined,
        high:          raw.regularMarketDayHigh as number | undefined,
        low:           raw.regularMarketDayLow as number | undefined,
        updatedAt:     new Date().toISOString(),
      });
    }

    return results;
  } catch (err) {
    console.error("[market] fetchIndices failed:", err);
    return [];
  }
}

// ── Market hours detection (IST = UTC+5:30) ─────────────────
export function isMarketOpen(): boolean {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const day = ist.getDay(); // 0=Sun, 6=Sat
  if (day === 0 || day === 6) return false;

  const hours = ist.getHours();
  const minutes = ist.getMinutes();
  const timeInMinutes = hours * 60 + minutes;
  const openTime  = 9 * 60 + 15;  // 9:15 AM IST
  const closeTime = 15 * 60 + 30; // 3:30 PM IST

  return timeInMinutes >= openTime && timeInMinutes <= closeTime;
}

export function formatIST(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// ── Popular NSE stocks for seeding watchlist ─────────────────
export const POPULAR_NSE_STOCKS = [
  { symbol: "RELIANCE",  name: "Reliance Industries" },
  { symbol: "TCS",       name: "Tata Consultancy Services" },
  { symbol: "HDFCBANK",  name: "HDFC Bank" },
  { symbol: "INFY",      name: "Infosys" },
  { symbol: "ICICIBANK", name: "ICICI Bank" },
  { symbol: "HINDUNILVR",name: "Hindustan Unilever" },
  { symbol: "SBIN",      name: "State Bank of India" },
  { symbol: "BAJFINANCE",name: "Bajaj Finance" },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank" },
  { symbol: "LT",        name: "Larsen & Toubro" },
  { symbol: "AXISBANK",  name: "Axis Bank" },
  { symbol: "WIPRO",     name: "Wipro" },
  { symbol: "ASIANPAINT",name: "Asian Paints" },
  { symbol: "MARUTI",    name: "Maruti Suzuki" },
  { symbol: "SUNPHARMA", name: "Sun Pharmaceutical" },
  { symbol: "TATAMOTORS",name: "Tata Motors" },
  { symbol: "TITAN",     name: "Titan Company" },
  { symbol: "ULTRACEMCO",name: "UltraTech Cement" },
  { symbol: "NESTLEIND", name: "Nestle India" },
  { symbol: "POWERGRID", name: "Power Grid Corporation" },
];

// ── Technical Indicators ─────────────────────────────────────
export function calcSMA(closes: number[], period: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) { result.push(NaN); continue; }
    const sum = closes.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
    result.push(sum / period);
  }
  return result;
}

export function calcRSI(closes: number[], period = 14): number[] {
  const result: number[] = new Array(closes.length).fill(NaN);
  if (closes.length < period + 1) return result;

  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  result[period] = 100 - 100 / (1 + avgGain / (avgLoss || 0.001));

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = Math.max(diff, 0);
    const loss = Math.max(-diff, 0);
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = 100 - 100 / (1 + avgGain / (avgLoss || 0.001));
  }

  return result;
}

export function calcMACD(closes: number[]): {
  macd: number[];
  signal: number[];
  histogram: number[];
} {
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macd  = closes.map((_, i) => ema12[i] - ema26[i]);
  const signal = calcEMA(macd.filter(Boolean), 9);
  const histogram = macd.map((m, i) => m - (signal[i] ?? 0));
  return { macd, signal, histogram };
}

function calcEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = [];
  let ema = values[0];
  result.push(ema);
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

export function calcBollingerBands(
  closes: number[],
  period = 20,
  multiplier = 2
): { upper: number[]; middle: number[]; lower: number[] } {
  const middle = calcSMA(closes, period);
  const upper: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) { upper.push(NaN); lower.push(NaN); continue; }
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = middle[i];
    const variance = slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / period;
    const stdDev = Math.sqrt(variance);
    upper.push(mean + multiplier * stdDev);
    lower.push(mean - multiplier * stdDev);
  }

  return { upper, middle, lower };
}

export function calcLinearRegression(closes: number[], days = 14): {
  slope: number;
  intercept: number;
  target: number;
  confidence: number;
} {
  const n = Math.min(closes.length, 90);
  const slice = closes.slice(-n);
  const x = slice.map((_, i) => i);
  const meanX = (n - 1) / 2;
  const meanY = slice.reduce((a, b) => a + b, 0) / n;

  let ssxx = 0, ssxy = 0;
  for (let i = 0; i < n; i++) {
    ssxx += (x[i] - meanX) ** 2;
    ssxy += (x[i] - meanX) * (slice[i] - meanY);
  }

  const slope = ssxy / ssxx;
  const intercept = meanY - slope * meanX;
  const target = slope * (n - 1 + days) + intercept;

  // R² for confidence
  const ssres = slice.reduce((acc, y, i) => {
    const pred = slope * i + intercept;
    return acc + (y - pred) ** 2;
  }, 0);
  const sstot = slice.reduce((acc, y) => acc + (y - meanY) ** 2, 0);
  const r2 = 1 - ssres / sstot;
  const confidence = Math.max(0, Math.min(100, r2 * 100));

  return { slope, intercept, target, confidence };
}
