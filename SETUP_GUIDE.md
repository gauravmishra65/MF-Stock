# Setup Guide — FolioNSE

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 18+ |
| npm | 9+ |
| Git | any |
| Supabase account | free tier OK |

---

## 1. Clone & install

```bash
git clone <your-repo-url>
cd "Consolidate MF & Stock"
npm install
```

> **Windows users**: If `npm` fails because of spaces in the path, run:
> ```bash
> node node_modules/vite/bin/vite.js
> ```
> instead of `npm run dev`.

---

## 2. Create Supabase project

1. Go to [supabase.com](https://supabase.com) → New Project
2. Note your **Project URL** and **anon public key** (Settings → API)

---

## 3. Run the database schema

In the Supabase **SQL Editor**, paste and run the entire contents of `supabase/schema.sql`.

This creates:
- `mutual_funds` — manual MF holdings
- `stocks` — legacy averaged stock positions
- `holdings` — multi-transaction buy/sell ledger
- `watchlist` — symbol watchlist with alert prices
- All RLS policies (each user sees only their own rows)
- `set_updated_at()` trigger on MF and stocks tables

---

## 4. Configure environment variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in the values:

```env
# Required — Supabase
VITE_SUPABASE_URL=https://xxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Optional — AI Assistant (leave blank to use demo mode)
VITE_ANTHROPIC_API_KEY=sk-ant-...
```

> **Security note**: `VITE_` prefix exposes the variable to the browser bundle.
> The Anthropic key is safe for a personal/internal tool but should be moved
> to a Supabase Edge Function for any publicly deployed version.

---

## 5. Start the dev server

```bash
npm run dev
```

App will be available at `http://localhost:5173`.

---

## 6. Create your account

1. Open `http://localhost:5173`
2. Click **Sign Up** on the auth screen
3. Enter your email and a password
4. Check your email for the confirmation link (Supabase sends this automatically)
5. After confirmation, sign in

---

## 7. Add your first holdings

### Mutual Funds (`/mutual-funds`)
Click **Add Fund** → fill in scheme name, category (Equity/Debt/Hybrid/…), units, avg NAV, current NAV.

### Stock Positions (`/stocks` — legacy)
Click **Add Stock** → fill in ticker (e.g. `RELIANCE`), exchange (NSE/BSE), quantity, avg price.

### Multi-transaction Holdings (`/portfolio`)
Click **+ Add Transaction** → choose BUY or SELL, enter symbol, qty, price, date, broker.
P&L and STCG/LTCG classification update automatically from live Yahoo Finance prices.

---

## 8. Environment variables reference

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_SUPABASE_URL` | Yes | Supabase project REST URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anonymous (public) key |
| `VITE_ANTHROPIC_API_KEY` | No | Powers AI Assistant; demo mode if absent |

---

## 9. Production deployment

### Vercel (recommended)

```bash
npm i -g vercel
vercel
```

Set the three environment variables in the Vercel dashboard (Project → Settings → Environment Variables).

### Netlify

```bash
npm run build
netlify deploy --prod --dir dist
```

### Self-hosted

```bash
npm run build        # outputs to dist/
npx serve dist       # static file server
```

---

## 10. Updating the database schema

If you need to add columns or tables after the initial setup, write a new SQL migration and run it in the Supabase SQL Editor. The `schema.sql` file uses `create table if not exists` and `create index if not exists`, so re-running it is safe.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Blank screen / auth redirect loop | Check `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set correctly |
| "relation does not exist" error | Run `supabase/schema.sql` in the SQL Editor |
| Prices not loading | Yahoo Finance may be rate-limiting; wait 30 seconds and refresh |
| AI Assistant shows "demo mode" | Add `VITE_ANTHROPIC_API_KEY` to `.env.local` |
| Windows: `npm run dev` fails with path error | Run `node node_modules/vite/bin/vite.js` directly |
