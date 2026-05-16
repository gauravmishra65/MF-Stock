// ============================================================
// Holdings & Watchlist data hooks — Supabase backend
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./auth";
import type { Exchange, Holding, StockSector, TransactionType, WatchlistItem } from "../types";

// ── DB row shapes ────────────────────────────────────────────
interface DbHolding {
  id: string;
  user_id: string;
  symbol: string;
  company_name: string;
  exchange: string;
  sector: string;
  transaction_type: string;
  quantity: number;
  buy_price: number;
  buy_date: string;
  broker: string | null;
  notes: string | null;
  created_at: string;
}

interface DbWatchlistItem {
  id: string;
  user_id: string;
  symbol: string;
  company_name: string;
  exchange: string;
  alert_price: number | null;
  added_at: string;
}

function fromDbHolding(row: DbHolding): Holding {
  return {
    id: row.id,
    userId: row.user_id,
    symbol: row.symbol,
    companyName: row.company_name,
    exchange: row.exchange as Exchange,
    sector: row.sector as StockSector,
    transactionType: row.transaction_type as TransactionType,
    quantity: Number(row.quantity),
    buyPrice: Number(row.buy_price),
    buyDate: row.buy_date,
    broker: row.broker ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
  };
}

function fromDbWatchlist(row: DbWatchlistItem): WatchlistItem {
  return {
    id: row.id,
    userId: row.user_id,
    symbol: row.symbol,
    companyName: row.company_name,
    exchange: row.exchange as Exchange,
    alertPrice: row.alert_price ?? undefined,
    addedAt: row.added_at,
  };
}

// ── useHoldings ──────────────────────────────────────────────
export interface HoldingsHook {
  holdings: Holding[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addHolding: (h: Omit<Holding, "id" | "userId" | "createdAt">) => Promise<{ error: string | null }>;
  deleteHolding: (id: string) => Promise<{ error: string | null }>;
}

export function useHoldings(): HoldingsHook {
  const { user } = useAuth();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) { setHoldings([]); setLoading(false); return; }
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("holdings")
      .select("*")
      .order("buy_date", { ascending: false });
    if (err) setError(err.message);
    else setHoldings((data ?? []).map((r) => fromDbHolding(r as DbHolding)));
    setLoading(false);
  }, [user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const addHolding: HoldingsHook["addHolding"] = async (h) => {
    if (!user) return { error: "Not signed in" };
    const { data, error: err } = await supabase
      .from("holdings")
      .insert({
        user_id: user.id,
        symbol: h.symbol,
        company_name: h.companyName,
        exchange: h.exchange,
        sector: h.sector,
        transaction_type: h.transactionType,
        quantity: h.quantity,
        buy_price: h.buyPrice,
        buy_date: h.buyDate,
        broker: h.broker ?? null,
        notes: h.notes ?? null,
      })
      .select()
      .single();
    if (err) return { error: err.message };
    if (data) setHoldings((prev) => [fromDbHolding(data as DbHolding), ...prev]);
    return { error: null };
  };

  const deleteHolding: HoldingsHook["deleteHolding"] = async (id) => {
    const { error: err } = await supabase.from("holdings").delete().eq("id", id);
    if (err) return { error: err.message };
    setHoldings((prev) => prev.filter((h) => h.id !== id));
    return { error: null };
  };

  return { holdings, loading, error, refresh, addHolding, deleteHolding };
}

// ── useWatchlist ─────────────────────────────────────────────
export interface WatchlistHook {
  items: WatchlistItem[];
  loading: boolean;
  refresh: () => Promise<void>;
  addItem: (symbol: string, companyName: string, exchange: Exchange, alertPrice?: number) => Promise<{ error: string | null }>;
  removeItem: (id: string) => Promise<{ error: string | null }>;
  isWatching: (symbol: string, exchange: Exchange) => boolean;
}

export function useWatchlist(): WatchlistHook {
  const { user } = useAuth();
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from("watchlist")
      .select("*")
      .order("added_at", { ascending: false });
    setItems((data ?? []).map((r) => fromDbWatchlist(r as DbWatchlistItem)));
    setLoading(false);
  }, [user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const addItem: WatchlistHook["addItem"] = async (symbol, companyName, exchange, alertPrice) => {
    if (!user) return { error: "Not signed in" };
    const { data, error: err } = await supabase
      .from("watchlist")
      .insert({ user_id: user.id, symbol, company_name: companyName, exchange, alert_price: alertPrice ?? null })
      .select()
      .single();
    if (err) return { error: err.message };
    if (data) setItems((prev) => [fromDbWatchlist(data as DbWatchlistItem), ...prev]);
    return { error: null };
  };

  const removeItem: WatchlistHook["removeItem"] = async (id) => {
    const { error: err } = await supabase.from("watchlist").delete().eq("id", id);
    if (err) return { error: err.message };
    setItems((prev) => prev.filter((w) => w.id !== id));
    return { error: null };
  };

  const isWatching = (symbol: string, exchange: Exchange) =>
    items.some((w) => w.symbol === symbol && w.exchange === exchange);

  return { items, loading, refresh, addItem, removeItem, isWatching };
}
