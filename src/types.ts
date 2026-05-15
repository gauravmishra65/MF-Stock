export type FundCategory =
  | "Equity"
  | "Debt"
  | "Hybrid"
  | "Index"
  | "ELSS"
  | "International";

export interface MutualFund {
  id: string;
  name: string;
  category: FundCategory;
  units: number;
  avgNav: number; // avg purchase NAV
  currentNav: number;
  purchaseDate: string; // ISO yyyy-mm-dd
  sipMonthly?: number; // optional monthly SIP amount
  notes?: string;
}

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
  | "Other";

export interface Stock {
  id: string;
  ticker: string;
  name: string;
  sector: StockSector;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  purchaseDate: string; // ISO yyyy-mm-dd
  notes?: string;
}

export type Currency = "INR" | "USD" | "EUR" | "GBP";
