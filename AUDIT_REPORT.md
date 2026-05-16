# CURRENT STATE AUDIT
> Generated: 2026-05-16 | Phase 0 Reconnaissance

---

## Tech Stack
| Layer           | Technology                                                    |
|-----------------|---------------------------------------------------------------|
| Framework       | React 18.3 + TypeScript 5.6                                  |
| Build Tool      | Vite 5.4                                                      |
| Styling         | Tailwind CSS 3.4 (class-based dark mode)                     |
| State           | React `useState` only — no global state library              |
| Auth            | Supabase Auth (email/password, session persisted)            |
| Database        | Supabase PostgreSQL (via `@supabase/supabase-js` client)     |
| ORM             | None — raw Supabase client queries                           |
| Charts          | Recharts 2.13                                                |
| Icons           | Lucide React 0.460                                           |
| Router          | React Router v6.28                                           |
| Backend Server  | **None** — pure frontend SPA, Supabase handles all DB/auth   |

---

## Pages Found

| Route          | File                                              | Description                        |
|----------------|---------------------------------------------------|------------------------------------|
| `/auth`        | `src/features/auth/AuthPage.tsx`                 | Login + Sign Up (Supabase)         |
| `/`            | `src/features/dashboard/DashboardPage.tsx`       | Combined MF + Stock overview       |
| `/mutual-funds`| `src/features/mutualFunds/MutualFundsPage.tsx`   | Mutual Fund CRUD + pie chart       |
| `/stocks`      | `src/features/stocks/StocksPage.tsx`             | Stock CRUD + sector pie chart      |
| `/settings`    | `src/features/settings/SettingsPage.tsx`         | Currency selector + account info   |

---

## Features Present

- ✅ Supabase email/password auth (login + sign up) with session persistence
- ✅ Row Level Security — all data scoped to authenticated `user_id`
- ✅ Mutual Fund CRUD (name, category, units, avg NAV, current NAV, purchase date, SIP, notes)
- ✅ Stock CRUD (ticker, name, sector, qty, avg price, current price, purchase date, notes)
- ✅ Unrealized P&L calculation (invested vs current value, % gain/loss)
- ✅ Category breakdown pie chart (MF by category, stocks by sector)
- ✅ CSV export (both modules)
- ✅ Dark / light theme toggle (localStorage-persisted)
- ✅ Currency display selector (INR / USD / EUR / GBP)
- ✅ Basic responsive layout (scrollable mobile top nav)
- ✅ Basic empty states with CTA button
- ✅ `en-IN` locale formatting via `Intl.NumberFormat`

---

## Features Missing (Full Gap vs. Phase 1 Spec)

### Authentication & Users
- ❌ No full Name, Mobile, PAN Number fields in registration
- ❌ No JWT refresh tokens / Remember Me toggle
- ❌ No password reset / email OTP flow
- ❌ No user profile / avatar upload page
- ❌ No ADMIN role vs USER role distinction
- ❌ No user preference storage (default market view, chart time range)

### Market Data
- ❌ No live NSE/BSE price integration (all prices manually entered)
- ❌ No NSE/BSE exchange field on stocks
- ❌ No stock symbol master database (StockMaster table)
- ❌ No live symbol search / typeahead
- ❌ No WebSocket live price streaming
- ❌ No market hours detection
- ❌ No index data (NIFTY 50, SENSEX, NIFTY BANK, NIFTY IT, NIFTY MIDCAP)
- ❌ No backend proxy for market API (no Express/Edge Functions layer)
- ❌ No caching (Redis / in-memory TTL)

### Portfolio Management
- ❌ No NSE/BSE exchange distinction on stock holdings
- ❌ No multi-transaction support (BUY/SELL history — just snapshot)
- ❌ No Watchlist feature
- ❌ No portfolio selector (single portfolio per user)
- ❌ No bulk CSV import
- ❌ No FIFO / average cost method toggle
- ❌ No broker field
- ❌ No transaction type (BUY/SELL)

### P&L & Reporting
- ❌ No dedicated P&L page
- ❌ No realized P&L (no SELL transaction tracking)
- ❌ No STCG vs LTCG classification
- ❌ No tax liability estimation
- ❌ No P&L over time chart (area chart)
- ❌ No best/worst performers chart
- ❌ No PDF export
- ❌ No portfolio health score

### Market Research
- ❌ No Market Overview page (no indices dashboard)
- ❌ No Top Gainers / Losers tables
- ❌ No sector performance heatmap
- ❌ No market breadth (A/D ratio)
- ❌ No Stock Research / Detail page
- ❌ No candlestick / OHLCV chart
- ❌ No key financials (P/E, EPS, dividend yield, ROE, D/E)
- ❌ No peer comparison
- ❌ No news integration
- ❌ No Screener with multi-filter
- ❌ No Corporate Events calendar

### AI / Predictions
- ❌ No technical analysis signals (SMA, RSI, MACD, Bollinger Bands)
- ❌ No price target prediction
- ❌ No portfolio health score (0–100 gauge)
- ❌ No AI Chat Assistant (Claude API integration)

### UI/UX
- ❌ No sidebar layout (top nav only)
- ❌ No collapsible sidebar with icon mode
- ❌ No scrolling market ticker strip in top nav
- ❌ No JetBrains Mono font for number displays
- ❌ No skeleton loaders (uses spinner instead)
- ❌ No micro-animations (price flash green/red on update)
- ❌ No mobile bottom navigation bar
- ❌ No virtual scrolling for large tables
- ❌ No lazy-loaded routes (all eagerly imported)
- ❌ No count-up animation on P&L values

### Security / Backend
- ❌ No rate limiting
- ❌ No Helmet.js security headers
- ❌ No backend proxy server (API keys exposed if added to frontend)
- ❌ No input sanitization middleware
- ❌ No PAN hashing (not stored at all currently)

---

## DB Schema

### Supabase PostgreSQL (existing tables)
```
mutual_funds
  id uuid PK | user_id uuid FK → auth.users | name text | category text
  units numeric | avg_nav numeric | current_nav numeric | purchase_date date
  sip_monthly numeric? | notes text? | created_at timestamptz | updated_at timestamptz

stocks
  id uuid PK | user_id uuid FK → auth.users | ticker text | name text | sector text
  quantity numeric | avg_price numeric | current_price numeric | purchase_date date
  notes text? | created_at timestamptz | updated_at timestamptz
```

### Missing DB Tables (need to add)
```
stock_master     — NSE/BSE symbol database (~10,000 records)
holdings         — Multi-transaction stock buy/sell history
watchlist        — User watchlist items with alert prices
market_index     — Index snapshot cache
portfolio        — Named portfolios per user
```

---

## Design System

| Token        | Current Value                          | Target Value         |
|--------------|----------------------------------------|----------------------|
| Primary BG   | `#fff` (light) / `#141923` (dark)     | `#0A0E1A` (dark)    |
| Card BG      | `#fff` / `#1f2632`                    | `#1A2236`           |
| Brand Blue   | `#2e72f5` (brand-500)                 | `#3B82F6`           |
| Profit Green | `text-emerald-600`                    | `#10B981`           |
| Loss Red     | `text-red-600`                        | `#EF4444`           |
| Font Family  | System UI (no custom fonts)           | Inter + JetBrains Mono |
| Layout       | Top nav bar (full-width)              | 240px sidebar + content |
| Shadows      | Subtle `1-2px` card shadow            | Deep `24-40px` dark glows |

---

## Performance Notes

- Bundle size: small (~30 files), no obvious issues
- No code splitting / lazy loading (4 routes, all eagerly imported)
- No skeleton loaders — uses `<Loader2 animate-spin>` spinner
- No virtual scrolling (acceptable at current data volume)
- All data re-fetched on hook mount (no React Query caching)
- Chart re-renders on every parent update (no `useMemo` on chart data — StocksPage does have this)
- Supabase client is a singleton — connection pooling handled automatically

---

## Summary

The existing app is a clean, well-structured **manual portfolio tracker** with solid Supabase foundations. It has good auth, CRUD, basic P&L math, and CSV export. 

**The gap to the target spec is enormous:** live market data, 10+ new pages, complete UI overhaul from light top-nav to dark sidebar, technical analysis, AI chat, NSE/BSE exchange support, multi-transaction history, realized P&L with tax calculations, corporate events, screener, and research pages are all absent.

**The Supabase foundation is kept** — no Express backend will be added; Supabase Edge Functions will proxy market data where CORS blocks direct calls. Yahoo Finance API (CORS-friendly, no key required) is used as the primary live data source.
