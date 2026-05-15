import { useCallback, useEffect, useState } from "react";
import { supabase, type DbMutualFund, type DbStock } from "./supabase";
import { useAuth } from "./auth";
import type { MutualFund, Stock } from "../types";

// ============================================================
// Mappers — DB row <-> TS domain type
// ============================================================
function fromDbFund(row: DbMutualFund): MutualFund {
  return {
    id: row.id,
    name: row.name,
    category: row.category as MutualFund["category"],
    units: Number(row.units),
    avgNav: Number(row.avg_nav),
    currentNav: Number(row.current_nav),
    purchaseDate: row.purchase_date,
    sipMonthly: row.sip_monthly == null ? undefined : Number(row.sip_monthly),
    notes: row.notes ?? undefined,
  };
}

// Insert payload — no id, Supabase generates UUID.
function fundInsertPayload(f: MutualFund, userId: string) {
  return {
    user_id: userId,
    name: f.name,
    category: f.category,
    units: f.units,
    avg_nav: f.avgNav,
    current_nav: f.currentNav,
    purchase_date: f.purchaseDate,
    sip_monthly: f.sipMonthly ?? null,
    notes: f.notes ?? null,
  };
}

// Update payload — same shape, used by .update() with .eq("id", ...).
function fundUpdatePayload(f: MutualFund, userId: string) {
  return fundInsertPayload(f, userId);
}

function fromDbStock(row: DbStock): Stock {
  return {
    id: row.id,
    ticker: row.ticker,
    name: row.name,
    sector: row.sector as Stock["sector"],
    quantity: Number(row.quantity),
    avgPrice: Number(row.avg_price),
    currentPrice: Number(row.current_price),
    purchaseDate: row.purchase_date,
    notes: row.notes ?? undefined,
  };
}

function stockInsertPayload(s: Stock, userId: string) {
  return {
    user_id: userId,
    ticker: s.ticker,
    name: s.name,
    sector: s.sector,
    quantity: s.quantity,
    avg_price: s.avgPrice,
    current_price: s.currentPrice,
    purchase_date: s.purchaseDate,
    notes: s.notes ?? null,
  };
}

function stockUpdatePayload(s: Stock, userId: string) {
  return stockInsertPayload(s, userId);
}

// ============================================================
// useFunds
// ============================================================
export interface FundsHook {
  funds: MutualFund[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addFund: (fund: MutualFund) => Promise<{ error: string | null }>;
  updateFund: (fund: MutualFund) => Promise<{ error: string | null }>;
  deleteFund: (id: string) => Promise<{ error: string | null }>;
}

export function useFunds(): FundsHook {
  const { user } = useAuth();
  const [funds, setFunds] = useState<MutualFund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setFunds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from("mutual_funds")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    else setFunds((data ?? []).map(fromDbFund));
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addFund: FundsHook["addFund"] = async (fund) => {
    if (!user) return { error: "Not signed in" };
    const { data, error } = await supabase
      .from("mutual_funds")
      .insert(fundInsertPayload(fund, user.id))
      .select()
      .single();
    if (error) return { error: error.message };
    if (data) setFunds((prev) => [fromDbFund(data as DbMutualFund), ...prev]);
    return { error: null };
  };

  const updateFund: FundsHook["updateFund"] = async (fund) => {
    if (!user) return { error: "Not signed in" };
    const { data, error } = await supabase
      .from("mutual_funds")
      .update(fundUpdatePayload(fund, user.id))
      .eq("id", fund.id)
      .select()
      .single();
    if (error) return { error: error.message };
    if (data) {
      const next = fromDbFund(data as DbMutualFund);
      setFunds((prev) => prev.map((f) => (f.id === next.id ? next : f)));
    }
    return { error: null };
  };

  const deleteFund: FundsHook["deleteFund"] = async (id) => {
    const { error } = await supabase.from("mutual_funds").delete().eq("id", id);
    if (error) return { error: error.message };
    setFunds((prev) => prev.filter((f) => f.id !== id));
    return { error: null };
  };

  return { funds, loading, error, refresh, addFund, updateFund, deleteFund };
}

// ============================================================
// useStocks
// ============================================================
export interface StocksHook {
  stocks: Stock[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addStock: (stock: Stock) => Promise<{ error: string | null }>;
  updateStock: (stock: Stock) => Promise<{ error: string | null }>;
  deleteStock: (id: string) => Promise<{ error: string | null }>;
}

export function useStocks(): StocksHook {
  const { user } = useAuth();
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setStocks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from("stocks")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    else setStocks((data ?? []).map(fromDbStock));
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addStock: StocksHook["addStock"] = async (stock) => {
    if (!user) return { error: "Not signed in" };
    const { data, error } = await supabase
      .from("stocks")
      .insert(stockInsertPayload(stock, user.id))
      .select()
      .single();
    if (error) return { error: error.message };
    if (data) setStocks((prev) => [fromDbStock(data as DbStock), ...prev]);
    return { error: null };
  };

  const updateStock: StocksHook["updateStock"] = async (stock) => {
    if (!user) return { error: "Not signed in" };
    const { data, error } = await supabase
      .from("stocks")
      .update(stockUpdatePayload(stock, user.id))
      .eq("id", stock.id)
      .select()
      .single();
    if (error) return { error: error.message };
    if (data) {
      const next = fromDbStock(data as DbStock);
      setStocks((prev) => prev.map((s) => (s.id === next.id ? next : s)));
    }
    return { error: null };
  };

  const deleteStock: StocksHook["deleteStock"] = async (id) => {
    const { error } = await supabase.from("stocks").delete().eq("id", id);
    if (error) return { error: error.message };
    setStocks((prev) => prev.filter((s) => s.id !== id));
    return { error: null };
  };

  return { stocks, loading, error, refresh, addStock, updateStock, deleteStock };
}
