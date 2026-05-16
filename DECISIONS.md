# Architecture & Design Decisions

## ADR-001: Yahoo Finance as Market Data Source

**Decision**: Use Yahoo Finance API (`query1.finance.yahoo.com`) for live NSE/BSE quotes and OHLCV history.

**Alternatives considered**:
- NSE India official API — requires server-side cookie injection, CORS-blocked in browser
- Alpha Vantage — requires API key, limited free tier (5 req/min)
- Polygon.io — US-centric, poor Indian market coverage

**Reasoning**: Yahoo Finance works directly from the browser (no CORS preflight issues), covers all NSE (.NS suffix) and BSE (.BO suffix) symbols, requires no API key, and returns structured JSON with quote, 52-week range, volume, and OHLCV data. Data is delayed ~15 minutes during market hours, which is acceptable for portfolio tracking.

**Trade-off**: Production should proxy through Supabase Edge Functions to avoid hitting Yahoo's IP-rate limits when multiple users share the same egress IP.

---

## ADR-002: No Express / Node Backend — Pure Supabase

**Decision**: Keep the architecture as a pure client-side SPA backed by Supabase (PostgreSQL + Auth + RLS), with no Express server.

**Reasoning**: Adding a Node server introduces infra complexity (hosting, secrets management, cold starts) that is unnecessary when Supabase already provides authenticated row-level-secure data access directly from the browser. Supabase Edge Functions can handle any server-side-only operations (market data proxy, AI proxy) if needed later.

---

## ADR-003: Two separate stock table paradigms — `stocks` and `holdings`

**Decision**: Retain the original `stocks` table (single-row-per-symbol averaged position) AND add a new `holdings` table (one-row-per-transaction).

**Reasoning**: The legacy `stocks` table powers the existing MutualFunds/Stocks pages without migration risk. The new `holdings` table supports multi-transaction BUY/SELL history required for accurate STCG/LTCG tax calculation. Portfolio Page uses `holdings`; legacy Stocks page uses `stocks`. Users can migrate to the new flow at their own pace.

---

## ADR-004: Zustand over Redux / React Context

**Decision**: Use Zustand for global client state (prices, UI prefs, chat history, indices).

**Reasoning**: Zustand has zero boilerplate, built-in `persist` middleware for localStorage sync, and works well with React 18 concurrent mode. Redux Toolkit would be overkill for this app's state complexity. React Context causes excessive re-renders for high-frequency price updates.

**State slices**:
- `usePriceStore` — quote cache (in-memory, no persist)
- `useMarketStore` — index values (in-memory)
- `useUIStore` — theme, currency, sidebar state (persisted to `folio-ui-prefs`)
- `useChatStore` — AI message history (persisted to `folio-chat-history`)

---

## ADR-005: In-memory quote cache with 15-second TTL

**Decision**: Cache Yahoo Finance quote results in a `Map<string, {data, ts}>` with a 15-second staleness window inside `market.ts`.

**Reasoning**: Multiple components on the same page may request quotes for the same symbol within a render cycle. Without caching, a 20-stock dashboard would fire 20 parallel HTTP requests every 30 seconds. The cache deduplicates these and keeps UI responsive without throttling Yahoo's API.

---

## ADR-006: Technical indicators computed client-side

**Decision**: SMA, RSI, MACD, Bollinger Bands, and Linear Regression are computed in `src/lib/market.ts` from OHLCV data returned by Yahoo Finance.

**Reasoning**: No paid data vendor or server-side computation needed. OHLCV history (up to 5 years) is fetched once per page load and cached for the session. Calculations run in < 5ms for typical history lengths.

**Disclaimer**: All signals are indicative only. A SEBI-mandated disclaimer is shown on the Stock Detail page.

---

## ADR-007: STCG/LTCG classification via `daysBetween(purchaseDate)`

**Decision**: Holdings held < 365 days are classified STCG (15% tax), ≥ 365 days are LTCG (10% on gains above ₹1L exemption).

**Simplifications**: Actual Indian tax rules distinguish between equity and debt, apply indexation for debt LTCG, and use different thresholds for FY 2024 budget changes. This implementation covers the common case for listed equity. The UI shows a "Consult a CA" disclaimer on all tax estimates.

---

## ADR-008: Dark-first Tailwind design system

**Decision**: All UI uses dark-mode-first colors defined as Tailwind config tokens (`surface.*`, `text.*`, `accent.*`, `profit`, `loss`).

**Reasoning**: The Bloomberg/Kite aesthetic requires a deep navy base (`#0A0E1A`). Rather than scattering `dark:` variants throughout components, dark mode is the default and light mode is opt-in via the `theme` toggle in Settings. The `dark` class is applied to `<html>` via `useUIStore`.

---

## ADR-009: Lazy-loaded routes

**Decision**: All page components are loaded with `React.lazy()` + `Suspense`.

**Reasoning**: The app has 13 routes. Eager-loading all pages would bloat the initial JS bundle. Lazy loading splits each page into a separate chunk, cutting initial load from ~800KB to ~150KB (auth + layout + dashboard only).

---

## ADR-010: AI Assistant uses Anthropic API directly from browser

**Decision**: The AI Assistant page calls `api.anthropic.com/v1/messages` directly with `VITE_ANTHROPIC_API_KEY`.

**Trade-off**: This exposes the API key in the browser bundle — acceptable for a personal/internal tool but **not safe for a public-facing app**. For production, move the AI call to a Supabase Edge Function that reads the key from a server-side secret. The assistant degrades gracefully when no key is set (demo mode with canned responses).
