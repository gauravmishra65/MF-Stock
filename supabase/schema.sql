-- ============================================================
-- Portfolio Console — Supabase schema
-- Run this entire file in the Supabase SQL Editor
-- (Project → SQL Editor → New query → paste → Run)
-- ============================================================

-- Required for gen_random_uuid()
create extension if not exists "pgcrypto";

-- ============================================================
-- mutual_funds table
-- ============================================================
create table if not exists public.mutual_funds (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  name            text not null,
  category        text not null check (
                    category in ('Equity','Debt','Hybrid','Index','ELSS','International')
                  ),
  units           numeric(18,4) not null check (units >= 0),
  avg_nav         numeric(18,4) not null check (avg_nav >= 0),
  current_nav     numeric(18,4) not null check (current_nav >= 0),
  purchase_date   date not null,
  sip_monthly     numeric(18,2),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists mutual_funds_user_id_idx
  on public.mutual_funds (user_id);

-- ============================================================
-- stocks table
-- ============================================================
create table if not exists public.stocks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  ticker          text not null,
  name            text not null,
  sector          text not null check (
                    sector in ('Technology','Financial','Healthcare','Consumer',
                               'Energy','Industrial','Utilities','Materials',
                               'Realty','Communication','Other')
                  ),
  quantity        numeric(18,4) not null check (quantity >= 0),
  avg_price       numeric(18,4) not null check (avg_price >= 0),
  current_price   numeric(18,4) not null check (current_price >= 0),
  purchase_date   date not null,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists stocks_user_id_idx
  on public.stocks (user_id);

-- ============================================================
-- updated_at trigger
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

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
-- Each user can only see and modify their own rows.
-- ============================================================
alter table public.mutual_funds enable row level security;
alter table public.stocks       enable row level security;

-- Drop existing policies (idempotent re-runs)
drop policy if exists "mf_select_own"  on public.mutual_funds;
drop policy if exists "mf_insert_own"  on public.mutual_funds;
drop policy if exists "mf_update_own"  on public.mutual_funds;
drop policy if exists "mf_delete_own"  on public.mutual_funds;

drop policy if exists "stk_select_own" on public.stocks;
drop policy if exists "stk_insert_own" on public.stocks;
drop policy if exists "stk_update_own" on public.stocks;
drop policy if exists "stk_delete_own" on public.stocks;

-- mutual_funds policies
create policy "mf_select_own"
  on public.mutual_funds for select
  using (auth.uid() = user_id);

create policy "mf_insert_own"
  on public.mutual_funds for insert
  with check (auth.uid() = user_id);

create policy "mf_update_own"
  on public.mutual_funds for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "mf_delete_own"
  on public.mutual_funds for delete
  using (auth.uid() = user_id);

-- stocks policies
create policy "stk_select_own"
  on public.stocks for select
  using (auth.uid() = user_id);

create policy "stk_insert_own"
  on public.stocks for insert
  with check (auth.uid() = user_id);

create policy "stk_update_own"
  on public.stocks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "stk_delete_own"
  on public.stocks for delete
  using (auth.uid() = user_id);

-- ============================================================
-- Sanity check: counts should be 0 right after running this
-- ============================================================
-- select count(*) from public.mutual_funds;
-- select count(*) from public.stocks;
