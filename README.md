# Portfolio Console — MF & Stocks

A unified portfolio tracker. Two independent modules under one app shell:

- **Mutual Funds** — NAV, units, SIPs, category-wise breakdown
- **Stocks** — equity positions, sector exposure, P&L

Backed by **Supabase** (auth + Postgres with Row Level Security), deployable to **Vercel** in minutes.

---

## Stack

- React 18 + TypeScript + Vite
- Tailwind CSS (dark-mode via `class`)
- React Router v6
- Recharts (charts)
- Lucide React (icons)
- Supabase JS v2 (auth + database)

---

## First-Time Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy the example env file:

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in your Supabase project URL + anon key:

```env
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon public key>
```

You can find both at **Supabase Dashboard → Project Settings → API**.

> The anon key is safe to embed in frontend code — Row Level Security policies (set up next) are what actually protect your data.

### 3. Create the database schema

Open the Supabase SQL Editor:

`https://supabase.com/dashboard/project/<your-ref>/sql/new`

Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates:

- `mutual_funds` and `stocks` tables
- An `updated_at` trigger
- RLS policies scoping every row to `auth.uid()`

You'll see `Success. No rows returned.` when it's done.

### 4. Enable email auth

In Supabase Dashboard → **Authentication → Providers → Email**:

- Enable **Email** provider (on by default).
- For development, you can disable **Confirm email** so signups work without email verification. For production, keep it on.

### 5. Run

```bash
npm run dev
```

Open the URL Vite prints (typically `http://localhost:5173`). You'll see a sign-up screen — create an account and start adding holdings.

---

## Pushing to GitHub

This repo is set up to live at **`gauravmishra65/MF-Stock`**. To push it for the first time:

```bash
git init
git add .
git commit -m "Initial commit: unified MF + Stocks portfolio console"
git branch -M main
git remote add origin https://github.com/gauravmishra65/MF-Stock.git
git push -u origin main
```

`.env.local` is in `.gitignore`, so your anon key never lands in the repo. `.env.example` shows the shape of expected env vars.

---

## Deploying to Vercel

### Option A — Vercel CLI

```bash
npm i -g vercel
vercel
```

When prompted, link the project to your GitHub repo. Then add the two env vars:

```bash
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
```

Re-deploy:

```bash
vercel --prod
```

### Option B — Vercel Dashboard (recommended)

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import `gauravmishra65/MF-Stock`
3. Vercel auto-detects Vite. Leave **Framework Preset** as Vite, **Build Command** as `npm run build`, **Output Directory** as `dist`.
4. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = `https://tkiozcofhjeubkblqngy.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = your anon public key
5. Click **Deploy**.

`vercel.json` in this repo handles SPA routing (so deep links like `/stocks` don't 404).

### Final Supabase tweak after deploy

In Supabase Dashboard → **Authentication → URL Configuration**, add your Vercel URL to **Site URL** and **Redirect URLs** so email confirmation links work.

---

## Project Layout

```
src/
├── App.tsx                # Routes (guards on auth)
├── main.tsx               # AuthProvider + Router
├── index.css              # Tailwind + component classes
├── types.ts               # MutualFund, Stock, Currency, etc.
├── lib/
│   ├── supabase.ts        # Supabase client + DB row types
│   ├── auth.tsx           # AuthProvider + useAuth()
│   ├── dataHooks.ts       # useFunds() + useStocks() — Supabase CRUD
│   ├── calculations.ts    # Aggregation, grouping, CSV export
│   ├── format.ts          # Currency / percent / number formatting
│   └── storage.ts         # localStorage hook (for UI prefs only)
├── components/            # Layout, StatCard, EmptyState
└── features/
    ├── auth/              # AuthPage (sign in / sign up)
    ├── dashboard/         # Combined dashboard
    ├── mutualFunds/       # MF tracker — page + form
    ├── stocks/            # Stock tracker — page + form
    └── settings/          # Account info, currency, sign out
supabase/
└── schema.sql             # Tables + RLS policies — run once in SQL editor
```

Each feature folder is self-contained. Adding a new module means dropping a new folder under `features/`, registering a route in `App.tsx`, and adding a nav item in `Layout.tsx`.

---

## Data Model

Two Postgres tables, both with RLS scoped to `auth.uid() = user_id`:

**`public.mutual_funds`**
| column | type | notes |
|---|---|---|
| id | uuid | primary key, default `gen_random_uuid()` |
| user_id | uuid | FK to `auth.users.id`, cascade on delete |
| name | text | |
| category | text | CHECK in (Equity, Debt, Hybrid, Index, ELSS, International) |
| units | numeric(18,4) | ≥ 0 |
| avg_nav | numeric(18,4) | ≥ 0 |
| current_nav | numeric(18,4) | ≥ 0 |
| purchase_date | date | |
| sip_monthly | numeric(18,2) | nullable |
| notes | text | nullable |
| created_at, updated_at | timestamptz | |

**`public.stocks`** — same shape, with `ticker`, `name`, `sector`, `quantity`, `avg_price`, `current_price`, `purchase_date`.

UI preferences (theme, display currency) stay in `localStorage` since they're device-specific.

---

## Common Tasks

- **Add a fund category**: edit the `FundCategory` type in `src/types.ts`, the `CATEGORIES` array in `src/features/mutualFunds/FundForm.tsx`, and the `CHECK` constraint in `supabase/schema.sql` (then run `ALTER TABLE ... DROP CONSTRAINT ... ADD CONSTRAINT ...` in Supabase).
- **Add a stock sector**: same pattern with `StockSector`, `SECTORS`, and the stocks check constraint.
- **Add currencies**: edit the `Currency` type and `CURRENCY_LOCALES` in `src/lib/format.ts`.
- **Tweak theme colors**: see `tailwind.config.js` — the `brand` and `ink` scales drive everything.

---

## Security Notes

- Anon key in the frontend is fine — that's how Supabase is designed to work. RLS policies enforce per-user data isolation server-side.
- Never embed the **`service_role`** key anywhere client-accessible. That key bypasses RLS.
- All four tables policies use `auth.uid()` from the JWT in the request, so even a tampered client can't read another user's data.

---

## License

MIT — do whatever you want.
