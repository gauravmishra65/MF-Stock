// ============================================================
// Zustand Stores — global state for prices, market, UI
// ============================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ChatMessage,
  Exchange,
  Holding,
  MarketIndex,
  Quote,
  UserPreferences,
  WatchlistItem,
} from "../types";
import { fetchIndices, fetchQuotes } from "./market";

// ── Price Store — live quote cache ───────────────────────────
interface PriceState {
  quotes: Record<string, Quote>;        // keyed by "SYMBOL.NS" or "SYMBOL.BO"
  lastUpdated: string | null;
  isRefreshing: boolean;
  setQuote: (key: string, quote: Quote) => void;
  setQuotes: (quotes: Quote[]) => void;
  getQuote: (symbol: string, exchange: Exchange) => Quote | null;
  refreshQuotes: (symbols: Array<{ symbol: string; exchange: Exchange }>) => Promise<void>;
}

export const usePriceStore = create<PriceState>((set, get) => ({
  quotes: {},
  lastUpdated: null,
  isRefreshing: false,

  setQuote(key, quote) {
    set((state) => ({ quotes: { ...state.quotes, [key]: quote } }));
  },

  setQuotes(quotes) {
    const map: Record<string, Quote> = { ...get().quotes };
    for (const q of quotes) {
      const key = `${q.symbol}.${q.exchange === "NSE" ? "NS" : "BO"}`;
      map[key] = q;
    }
    set({ quotes: map, lastUpdated: new Date().toISOString() });
  },

  getQuote(symbol, exchange) {
    const key = `${symbol}.${exchange === "NSE" ? "NS" : "BO"}`;
    return get().quotes[key] ?? null;
  },

  async refreshQuotes(symbols) {
    if (symbols.length === 0 || get().isRefreshing) return;
    set({ isRefreshing: true });
    try {
      const quotes = await fetchQuotes(symbols);
      get().setQuotes(quotes);
    } finally {
      set({ isRefreshing: false });
    }
  },
}));

// ── Market Store — indices, top movers ───────────────────────
interface MarketState {
  indices: MarketIndex[];
  topGainers: Quote[];
  topLosers: Quote[];
  isLoading: boolean;
  lastUpdated: string | null;
  refreshIndices: () => Promise<void>;
}

export const useMarketStore = create<MarketState>((set) => ({
  indices: [],
  topGainers: [],
  topLosers: [],
  isLoading: false,
  lastUpdated: null,

  async refreshIndices() {
    set({ isLoading: true });
    try {
      const indices = await fetchIndices();
      set({ indices, lastUpdated: new Date().toISOString() });
    } finally {
      set({ isLoading: false });
    }
  },
}));

// ── Holdings Store — user portfolio data ─────────────────────
interface HoldingsState {
  holdings: Holding[];
  watchlist: WatchlistItem[];
  isLoading: boolean;
  setHoldings: (holdings: Holding[]) => void;
  addHolding: (holding: Holding) => void;
  removeHolding: (id: string) => void;
  setWatchlist: (items: WatchlistItem[]) => void;
  addWatchlistItem: (item: WatchlistItem) => void;
  removeWatchlistItem: (id: string) => void;
}

export const useHoldingsStore = create<HoldingsState>((set) => ({
  holdings: [],
  watchlist: [],
  isLoading: false,

  setHoldings: (holdings) => set({ holdings }),
  addHolding: (holding) => set((state) => ({ holdings: [...state.holdings, holding] })),
  removeHolding: (id) => set((state) => ({
    holdings: state.holdings.filter((h) => h.id !== id),
  })),

  setWatchlist: (watchlist) => set({ watchlist }),
  addWatchlistItem: (item) => set((state) => ({ watchlist: [...state.watchlist, item] })),
  removeWatchlistItem: (id) => set((state) => ({
    watchlist: state.watchlist.filter((w) => w.id !== id),
  })),
}));

// ── UI / Preferences Store (persisted) ───────────────────────
interface UIState extends UserPreferences {
  setTheme: (theme: "dark" | "light") => void;
  setCurrency: (currency: UserPreferences["currency"]) => void;
  setDefaultExchange: (exchange: UserPreferences["defaultExchange"]) => void;
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: "dark",
      currency: "INR",
      defaultExchange: "BOTH",
      defaultChartRange: "1Y",
      sidebarCollapsed: false,

      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setDefaultExchange: (defaultExchange) => set({ defaultExchange }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: "folio-ui-prefs",
      storage: createJSONStorage(() => localStorage),
    }
  )
);

// ── AI Chat Store (persisted) ────────────────────────────────
interface ChatState {
  messages: ChatMessage[];
  isStreaming: boolean;
  addMessage: (msg: ChatMessage) => void;
  setStreaming: (v: boolean) => void;
  clearHistory: () => void;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      messages: [],
      isStreaming: false,
      addMessage: (msg) => set((state) => ({
        messages: [...state.messages.slice(-99), msg], // keep last 100
      })),
      setStreaming: (isStreaming) => set({ isStreaming }),
      clearHistory: () => set({ messages: [] }),
    }),
    {
      name: "folio-chat-history",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
