import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Don't throw at import time so Vite dev server can still boot;
  // surface a clear runtime warning instead.
  // eslint-disable-next-line no-console
  console.warn(
    "Missing Supabase env vars. Copy .env.example to .env.local and fill in VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY."
  );
}

export const supabase = createClient(url ?? "", anonKey ?? "", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

// DB row shapes — match SQL column names (snake_case).
export interface DbMutualFund {
  id: string;
  user_id: string;
  name: string;
  category: string;
  units: number;
  avg_nav: number;
  current_nav: number;
  purchase_date: string;
  sip_monthly: number | null;
  notes: string | null;
  created_at: string;
}

export interface DbStock {
  id: string;
  user_id: string;
  ticker: string;
  name: string;
  sector: string;
  quantity: number;
  avg_price: number;
  current_price: number;
  purchase_date: string;
  notes: string | null;
  created_at: string;
}
