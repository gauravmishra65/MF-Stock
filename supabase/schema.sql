-- ============================================================
-- FolioNSE — Supabase schema v2
-- Run this entire file in the Supabase SQL Editor
-- ============================================================

create extension if not exists "pgcrypto";

-- ============================================================
-- mutual_funds (existing)
-- ============================================================
create table if not exists public.mutual_funds (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  category      text not null check (category in ('Equity','Debt','Hybrid','Index','ELSS','International')),
  units         numeric(18,4) not null check (units >= 0),
  avg_nav       numeric(18,4) not null check (avg_nav >= 0),
  current_nav   numeric(18,4) not null check (current_nav >= 0),
  purchase_date date not null,
  sip_monthly   numeric(18,2),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ============================================================
-- stocks (existing, enhanced with exchange field)
-- ============================================================
create table if not exists public.stocks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  ticker        text not null,
  name          text not null,
  sector        text not null check (sector in (
                  'Technology','Financial','Healthcare','Consumer','Energy',
                  'Industrial','Utilities','Materials','Realty','Communication',
                  'Automobile','FMCG','Pharma','Metal','Oil & Gas','Other'
                )),
  exchange      text not null default 'NSE' check (exchange in ('NSE','BSE')),
  quantity      numeric(18,4) not null check (quantity >= 0),
  avg_price     numeric(18,4) not null check (avg_price >= 0),
  current_price numeric(18,4) not null check (current_price >= 0),
  purchase_date date not null,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ============================================================
-- holdings (new — multi-transaction history)
-- ============================================================
create table if not exists public.holdings (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  symbol           text not null,
  company_name     text not null,
  exchange         text not null check (exchange in ('NSE','BSE')),
  sector           text not null default 'Other',
  transaction_type text not null check (transaction_type in ('BUY','SELL')),
  quantity         numeric(18,4) not null check (quantity > 0),
  buy_price        numeric(18,4) not null check (buy_price > 0),
  buy_date         date not null,
  broker           text,
  notes            text,
  created_at       timestamptz not null default now()
);

create index if not exists holdings_user_id_idx on public.holdings (user_id);
create index if not exists holdings_symbol_idx  on public.holdings (symbol, exchange);

-- ============================================================
-- watchlist (new)
-- ============================================================
create table if not exists public.watchlist (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  symbol       text not null,
  company_name text not null,
  exchange     text not null check (exchange in ('NSE','BSE')),
  alert_price  numeric(18,4),
  added_at     timestamptz not null default now(),
  unique (user_id, symbol, exchange)
);

create index if not exists watchlist_user_id_idx on public.watchlist (user_id);

-- ============================================================
-- updated_at trigger (reusable)
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists trg_mutual_funds_updated_at on public.mutual_funds;
create trigger trg_mutual_funds_updated_at
  before update on public.mutual_funds
  for each row execute function public.set_updated_at();

drop trigger if exists trg_stocks_updated_at on public.stocks;
create trigger trg_stocks_updated_at
  before update on public.stocks
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.mutual_funds enable row level security;
alter table public.stocks       enable row level security;
alter table public.holdings     enable row level security;
alter table public.watchlist    enable row level security;

-- Drop and recreate all policies (idempotent)
drop policy if exists "mf_select_own"   on public.mutual_funds;
drop policy if exists "mf_insert_own"   on public.mutual_funds;
drop policy if exists "mf_update_own"   on public.mutual_funds;
drop policy if exists "mf_delete_own"   on public.mutual_funds;
drop policy if exists "stk_select_own"  on public.stocks;
drop policy if exists "stk_insert_own"  on public.stocks;
drop policy if exists "stk_update_own"  on public.stocks;
drop policy if exists "stk_delete_own"  on public.stocks;
drop policy if exists "hld_select_own"  on public.holdings;
drop policy if exists "hld_insert_own"  on public.holdings;
drop policy if exists "hld_delete_own"  on public.holdings;
drop policy if exists "wl_select_own"   on public.watchlist;
drop policy if exists "wl_insert_own"   on public.watchlist;
drop policy if exists "wl_delete_own"   on public.watchlist;

create policy "mf_select_own"  on public.mutual_funds for select using (auth.uid() = user_id);
create policy "mf_insert_own"  on public.mutual_funds for insert with check (auth.uid() = user_id);
create policy "mf_update_own"  on public.mutual_funds for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "mf_delete_own"  on public.mutual_funds for delete using (auth.uid() = user_id);

create policy "stk_select_own" on public.stocks for select using (auth.uid() = user_id);
create policy "stk_insert_own" on public.stocks for insert with check (auth.uid() = user_id);
create policy "stk_update_own" on public.stocks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "stk_delete_own" on public.stocks for delete using (auth.uid() = user_id);

create policy "hld_select_own" on public.holdings for select using (auth.uid() = user_id);
create policy "hld_insert_own" on public.holdings for insert with check (auth.uid() = user_id);
create policy "hld_delete_own" on public.holdings for delete using (auth.uid() = user_id);

create policy "wl_select_own"  on public.watchlist for select using (auth.uid() = user_id);
create policy "wl_insert_own"  on public.watchlist for insert with check (auth.uid() = user_id);
create policy "wl_delete_own"  on public.watchlist for delete using (auth.uid() = user_id);
