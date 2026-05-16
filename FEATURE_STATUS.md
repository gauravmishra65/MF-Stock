# Feature Status — FolioNSE

Legend: ✅ Implemented · 🟡 Partial · ❌ Not implemented

---

## Phase 1 — Auth & Identity

| Feature | Status | Notes |
|---------|--------|-------|
| Email + password sign up | ✅ | Supabase auth |
| Email + password sign in | ✅ | |
| Sign out | ✅ | |
| Auth redirect (unauthenticated → /auth) | ✅ | |
| Magic link / OTP login | ❌ | Not wired |
| Google OAuth | ❌ | Not wired |
| Password reset flow | ❌ | Not wired |

---

## Phase 2 — Market Data

| Feature | Status | Notes |
|---------|--------|-------|
| Live NSE quotes (Yahoo Finance) | ✅ | 15-min delay |
| Live BSE quotes | ✅ | `.BO` suffix |
| Market indices (Nifty, Sensex, Bank Nifty, IT, Midcap) | ✅ | |
| Market open/closed indicator (IST 9:15–15:30) | ✅ | |
| OHLCV history (1D / 1W / 1M / 3M / 6M / 1Y / 5Y) | ✅ | |
| Auto-refresh quotes every 30s | ✅ | Dashboard + Market page |
| In-memory quote cache (15s TTL) | ✅ | |
| Top gainers / losers | ✅ | From POPULAR_NSE_STOCKS |
| Scrolling market ticker strip | ✅ | In topbar |

---

## Phase 3 — Portfolio Management

| Feature | Status | Notes |
|---------|--------|-------|
| Mutual fund CRUD (legacy) | ✅ | `/mutual-funds` page |
| Stock positions CRUD (legacy, single-row) | ✅ | `/stocks` page |
| Multi-transaction holdings (BUY/SELL ledger) | ✅ | `/portfolio` page |
| Position aggregation from transactions | ✅ | Computed in PortfolioPage |
| Live price enrichment of positions | ✅ | Via usePriceStore |
| NSE / BSE exchange distinction | ✅ | `.NS` / `.BO` suffix logic |
| Export to CSV (MF, Stocks, P&L) | ✅ | |
| SIP tracking | ✅ | On MutualFunds page |

---

## Phase 4 — P&L & Tax

| Feature | Status | Notes |
|---------|--------|-------|
| Unrealized P&L (all holdings) | ✅ | |
| Live price enrichment for P&L | ✅ | |
| Today's P&L (approx from day change %) | ✅ | |
| STCG / LTCG classification (< / ≥ 365 days) | ✅ | |
| STCG tax estimate (15%) | ✅ | Realized rows only |
| LTCG tax estimate (10%, ₹1L exemption) | ✅ | |
| Realized P&L from SELL transactions | 🟡 | Data model ready; UI shows placeholder until SELLs are logged |
| Financial year filter (FY 2023-24 → 2025-26) | ✅ | |
| P&L bar chart (top performers) | ✅ | |
| Export P&L to CSV | ✅ | |

---

## Phase 5 — Market Research

| Feature | Status | Notes |
|---------|--------|-------|
| Stock search (by symbol / name) | ✅ | ResearchPage |
| Stock detail page | ✅ | `/research/:exchange/:symbol` |
| Quote header (price, change, change %) | ✅ | |
| 6 key stats (volume, market cap, PE, 52W range, EPS) | ✅ | |
| OHLCV area chart (7 time ranges) | ✅ | |
| SMA-20 / SMA-50 overlay on chart | ✅ | |
| RSI signal | ✅ | |
| MACD signal | ✅ | |
| Bollinger Bands signal | ✅ | |
| Linear regression price target (14-day) | ✅ | With SEBI disclaimer |
| Overall signal badge (Strong Buy → Strong Sell) | ✅ | |
| Candlestick chart | ❌ | Area chart only (Recharts has no built-in candlestick) |

---

## Phase 6 — Screener

| Feature | Status | Notes |
|---------|--------|-------|
| Filter by change % range | ✅ | |
| Filter by price range | ✅ | |
| Sort by change %, price, volume | ✅ | |
| Results table with Research links | ✅ | |
| Fundamental filters (P/E, market cap, debt) | ❌ | Yahoo Finance doesn't return these in bulk quote |
| Save/load screener presets | ❌ | Not implemented |
| BSE screener | 🟡 | UI has NSE only; code supports BSE via exchange param |

---

## Phase 7 — Watchlist

| Feature | Status | Notes |
|---------|--------|-------|
| Add symbol to watchlist | ✅ | Supabase `watchlist` table |
| Remove from watchlist | ✅ | |
| Live prices on watchlist | ✅ | Auto-refresh every 30s |
| Alert price column | ✅ | Stored, not yet triggering notifications |
| Price alerts / push notifications | ❌ | Not implemented |

---

## Phase 8 — Corporate Events Calendar

| Feature | Status | Notes |
|---------|--------|-------|
| Events page UI | ✅ | `/events` |
| Static sample events (board meetings, dividends, results) | ✅ | |
| Live events from NSE/BSE API | ❌ | NSE corporate action API requires server-side scraping |

---

## Phase 9 — AI Assistant

| Feature | Status | Notes |
|---------|--------|-------|
| Chat UI with message history | ✅ | |
| Portfolio context injected into system prompt | ✅ | Stock positions, sector exposure |
| Persistent chat history (localStorage) | ✅ | |
| Suggested questions | ✅ | |
| Typing indicator | ✅ | |
| Demo mode (no API key) | ✅ | Canned responses |
| Claude claude-3-5-haiku-20241022 model | ✅ | |
| Streaming responses | ❌ | Non-streaming for simplicity |

---

## Phase 10 — UI / UX

| Feature | Status | Notes |
|---------|--------|-------|
| Dark-first Bloomberg-style theme | ✅ | `#0A0E1A` deep navy base |
| Light mode toggle | ✅ | Via Settings page |
| Collapsible 240px sidebar | ✅ | Persisted in Zustand |
| Mobile hamburger + overlay | ✅ | |
| Mobile bottom nav (5 icons) | ✅ | |
| Inter + JetBrains Mono fonts | ✅ | Google Fonts |
| Green / red profit / loss color system | ✅ | `text-profit` / `text-loss` tokens |
| NSE (orange) / BSE (blue) exchange chips | ✅ | |
| Skeleton loading states | ✅ | On all data-heavy tables |
| Toast notifications (react-hot-toast) | ✅ | |
| Responsive tables (horizontal scroll) | ✅ | |
| Lazy-loaded routes | ✅ | All 13 pages |

---

## Summary

| Category | Implemented | Partial | Not Implemented |
|----------|------------|---------|-----------------|
| Auth | 4 | 0 | 3 |
| Market Data | 10 | 0 | 0 |
| Portfolio | 8 | 0 | 0 |
| P&L & Tax | 9 | 1 | 0 |
| Research | 10 | 0 | 1 |
| Screener | 4 | 1 | 2 |
| Watchlist | 4 | 0 | 1 |
| Events | 2 | 0 | 1 |
| AI Assistant | 7 | 0 | 1 |
| UI/UX | 13 | 0 | 0 |
| **Total** | **71** | **2** | **9** |
