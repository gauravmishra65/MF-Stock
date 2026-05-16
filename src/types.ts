// ============================================================
// Core domain types — NSE & BSE Portfolio Tracker
// ============================================================

export type Exchange = "NSE" | "BSE";
export type Currency = "INR" | "USD" | "EUR" | "GBP";

export type TransactionType = "BUY" | "SELL";

export type FundCategory =
  | "Equity"
  | "Debt"
  | "Hybrid"
  | "Index"
  | "ELSS"
  | "International";

export type StockSector =
  | "Technology"
  | "Financial"
  | "Healthcare"
  | "Consumer"
  | "Energy"
  | "Industrial"
  | "Utilities"
  | "Materials"
  | "Realty"
  | "Communication"
  | "Automobile"
  | "FMCG"
  | "Pharma"
  | "Metal"
  | "Oil & Gas"
  | "Other";

export type MarketCapCategory = "Large Cap" | "Mid Cap" | "Small Cap" | "Micro Cap";

// ── Stock Master (NSE/BSE symbol database) ──────────────────
export interface StockMaster {
  id: string;
  symbol: string;
  companyName: string;
  exchange: Exchange;
  isin: string;
  sector: StockSector;
  industry: string;
  marketCapCategory: MarketCapCategory;
  isActive: boolean;
}

// ── Live market quote ────────────────────────────────────────
export interface Quote {
  symbol: string;
  exchange: Exchange;
  companyName: string;
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  volume: number;
  marketCap?: number;
  pe?: number;
  eps?: number;
  weekHigh52?: number;
  weekLow52?: number;
  updatedAt: string;
}

// ── Market Index ─────────────────────────────────────────────
export interface MarketIndex {
  name: string;
  symbol: string;
  exchange: Exchange;
  lastPrice: number;
  change: number;
  changePercent: number;
  open?: number;
  high?: number;
  low?: number;
  updatedAt: string;
}

// ── Holdings (multi-transaction) ─────────────────────────────
export interface Holding {
  id: string;
  userId: string;
  symbol: string;
  companyName: string;
  exchange: Exchange;
  sector: StockSector;
  transactionType: TransactionType;
  quantity: number;
  buyPrice: number;
  buyDate: string;        // ISO yyyy-mm-dd
  broker?: string;
  notes?: string;
  createdAt: string;
}

// ── Aggregated position (computed from holdings) ─────────────
export interface Position {
  symbol: string;
  companyName: string;
  exchange: Exchange;
  sector: StockSector;
  totalQuantity: number;
  avgBuyPrice: number;
  totalInvested: number;
  currentPrice: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
  dayChange: number;
  dayChangePercent: number;
  holdings: Holding[];
}

// ── Watchlist ────────────────────────────────────────────────
export interface WatchlistItem {
  id: string;
  userId: string;
  symbol: string;
  companyName: string;
  exchange: Exchange;
  alertPrice?: number;
  addedAt: string;
  quote?: Quote;
}

// ── Mutual Fund (legacy + enhanced) ─────────────────────────
export interface MutualFund {
  id: string;
  name: string;
  category: FundCategory;
  units: number;
  avgNav: number;
  currentNav: number;
  purchaseDate: string;
  sipMonthly?: number;
  notes?: string;
}

// ── Stock (legacy — kept for backward compat) ────────────────
export interface Stock {
  id: string;
  ticker: string;
  name: string;
  sector: StockSector;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  purchaseDate: string;
  exchange?: Exchange;
  notes?: string;
}

// ── Portfolio summary ────────────────────────────────────────
export interface PortfolioSummary {
  totalInvested: number;
  currentValue: number;
  totalPnl: number;
  totalPnlPercent: number;
  todayPnl: number;
  todayPnlPercent: number;
  positionCount: number;
  winners: number;
  losers: number;
}

// ── Realized P&L entry ───────────────────────────────────────
export interface RealizedPnL {
  symbol: string;
  companyName: string;
  exchange: Exchange;
  buyDate: string;
  sellDate: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  pnl: number;
  holdingDays: number;
  isSTCG: boolean;   // < 365 days = Short Term Capital Gain
  taxRate: number;   // 15% STCG, 10% LTCG
  estimatedTax: number;
  financialYear: string;
}

// ── Technical signal ─────────────────────────────────────────
export type SignalDirection = "BUY" | "SELL" | "NEUTRAL";

export interface TechnicalSignal {
  name: string;
  value: string | number;
  signal: SignalDirection;
  description: string;
}

// ── OHLCV candle ─────────────────────────────────────────────
export interface OHLCVCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ── Corporate event ──────────────────────────────────────────
export type EventType = "Dividend" | "Bonus" | "Split" | "Rights" | "Earnings" | "AGM";

export interface CorporateEvent {
  id: string;
  symbol: string;
  companyName: string;
  exchange: Exchange;
  eventType: EventType;
  eventDate: string;
  description: string;
  amount?: number;
  ratio?: string;
}

// ── UI preferences ───────────────────────────────────────────
export interface UserPreferences {
  theme: "dark" | "light";
  currency: Currency;
  defaultExchange: Exchange | "BOTH";
  defaultChartRange: "1D" | "1W" | "1M" | "3M" | "6M" | "1Y" | "5Y";
  sidebarCollapsed: boolean;
}

// ── Screener filters ─────────────────────────────────────────
export interface ScreenerFilters {
  exchange: Exchange | "BOTH";
  sector?: StockSector;
  marketCapCategory?: MarketCapCategory;
  peMin?: number;
  peMax?: number;
  priceMin?: number;
  priceMax?: number;
  volumeMin?: number;
  weekHighProximityPercent?: number;
  weekLowProximityPercent?: number;
}

// ── Chat message (AI assistant) ──────────────────────────────
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}
