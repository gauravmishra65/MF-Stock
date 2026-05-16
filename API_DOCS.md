# API Documentation — FolioNSE

This app has two categories of external API interactions:
1. **Supabase** — user data (auth + database)
2. **Yahoo Finance** — live market data (read-only, unauthenticated)

---

## Supabase Tables

All tables enforce Row Level Security: `auth.uid() = user_id`.

### `mutual_funds`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | auto-generated |
| `user_id` | uuid FK → `auth.users` | set automatically |
| `name` | text | e.g. "Mirae Asset Large Cap Fund" |
| `category` | text | `Equity \| Debt \| Hybrid \| Index \| ELSS \| International` |
| `units` | numeric(18,4) | |
| `avg_nav` | numeric(18,4) | purchase average NAV |
| `current_nav` | numeric(18,4) | latest NAV (manually updated) |
| `purchase_date` | date | |
| `sip_monthly` | numeric(18,2) | nullable, monthly SIP amount |
| `notes` | text | nullable |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | auto-updated by trigger |

### `stocks` (legacy averaged positions)

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `ticker` | text | e.g. "RELIANCE" |
| `name` | text | e.g. "Reliance Industries Ltd" |
| `sector` | text | see sector enum in schema.sql |
| `exchange` | text | `NSE \| BSE` (default NSE) |
| `quantity` | numeric(18,4) | |
| `avg_price` | numeric(18,4) | weighted average buy price |
| `current_price` | numeric(18,4) | manually entered or updated live |
| `purchase_date` | date | |
| `notes` | text | nullable |
| `created_at` / `updated_at` | timestamptz | |

### `holdings` (multi-transaction ledger)

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `symbol` | text | e.g. "INFY" |
| `company_name` | text | |
| `exchange` | text | `NSE \| BSE` |
| `sector` | text | |
| `transaction_type` | text | `BUY \| SELL` |
| `quantity` | numeric(18,4) | must be > 0 |
| `buy_price` | numeric(18,4) | price per unit |
| `buy_date` | date | |
| `broker` | text | nullable |
| `notes` | text | nullable |
| `created_at` | timestamptz | |

Indexes: `(user_id)`, `(symbol, exchange)`

### `watchlist`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `symbol` | text | |
| `company_name` | text | |
| `exchange` | text | `NSE \| BSE` |
| `alert_price` | numeric(18,4) | nullable, future price alert |
| `added_at` | timestamptz | |

Unique constraint: `(user_id, symbol, exchange)`

---

## Supabase Auth

Supabase handles auth via `@supabase/supabase-js`. The client is initialised in `src/lib/supabase.ts` using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

```ts
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(url, anonKey);
```

Auth methods used:
- `supabase.auth.signUp({ email, password })`
- `supabase.auth.signInWithPassword({ email, password })`
- `supabase.auth.signOut()`
- `supabase.auth.getSession()` / `onAuthStateChange()`

---

## Yahoo Finance Endpoints

Base URL: `https://query1.finance.yahoo.com`

All requests are unauthenticated GET requests. Data is delayed ~15 minutes.

### Quote (real-time snapshot)

```
GET /v7/finance/quote?symbols=RELIANCE.NS,INFY.NS&fields=symbol,regularMarketPrice,...
```

**Symbol format**: Append `.NS` for NSE, `.BO` for BSE.

**Response shape** (simplified):
```json
{
  "quoteResponse": {
    "result": [
      {
        "symbol": "RELIANCE.NS",
        "longName": "Reliance Industries Limited",
        "regularMarketPrice": 2890.50,
        "regularMarketChange": 12.30,
        "regularMarketChangePercent": 0.43,
        "regularMarketVolume": 4820000,
        "fiftyTwoWeekHigh": 3217.90,
        "fiftyTwoWeekLow": 2220.30,
        "marketCap": 19580000000000,
        "trailingPE": 28.4
      }
    ]
  }
}
```

**Implemented in**: `src/lib/market.ts → fetchQuotes()`

### OHLCV History

```
GET /v8/finance/chart/RELIANCE.NS?range=1y&interval=1d
```

**Range values**: `1d`, `5d`, `1mo`, `3mo`, `6mo`, `1y`, `5y`
**Interval values**: `1m`, `5m`, `1d`, `1wk`, `1mo`

**Response shape** (simplified):
```json
{
  "chart": {
    "result": [{
      "timestamp": [1700000000, ...],
      "indicators": {
        "quote": [{
          "open": [...],
          "high": [...],
          "low": [...],
          "close": [...],
          "volume": [...]
        }]
      }
    }]
  }
}
```

**Implemented in**: `src/lib/market.ts → fetchHistory()`

### Market Indices

Indices are fetched as regular quotes using special Yahoo symbols:

| Index | Yahoo Symbol |
|-------|-------------|
| NIFTY 50 | `^NSEI` |
| SENSEX | `^BSESN` |
| NIFTY Bank | `^NSEBANK` |
| NIFTY IT | `^CNXIT` |
| NIFTY Midcap 100 | `NIFTY_MIDCAP_100.NS` |

**Implemented in**: `src/lib/market.ts → fetchIndices()`

---

## Anthropic Claude API (AI Assistant)

```
POST https://api.anthropic.com/v1/messages
Authorization: x-api-key: <VITE_ANTHROPIC_API_KEY>
anthropic-version: 2023-06-01
anthropic-dangerous-direct-browser-access: true
```

**Request body**:
```json
{
  "model": "claude-3-5-haiku-20241022",
  "max_tokens": 1024,
  "system": "<portfolio context injected here>",
  "messages": [
    { "role": "user", "content": "What is my best performing stock?" }
  ]
}
```

**Security**: The API key is embedded in the browser bundle. For a public deployment, proxy through a Supabase Edge Function to keep the key server-side.

**Implemented in**: `src/features/assistant/AssistantPage.tsx`

---

## Client-side Technical Indicators

Computed in `src/lib/market.ts` from OHLCV data:

| Function | Input | Output |
|----------|-------|--------|
| `calcSMA(closes, period)` | number[], number | number[] |
| `calcRSI(closes, period=14)` | number[], number | number[] |
| `calcMACD(closes)` | number[] | `{macd, signal, histogram}[]` |
| `calcBollingerBands(closes, period=20, mult=2)` | number[], ... | `{upper, middle, lower}[]` |
| `calcLinearRegression(closes, days=14)` | number[], number | `{slope, intercept, target, confidence}` |
