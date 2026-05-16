# Market Data Platform — Architecture Reference

## Table of Contents
1. [System Overview](#system-overview)
2. [Feed Type Decision Matrix](#feed-type-decision-matrix)
3. [Vendor vs Direct Exchange Decision Matrix](#vendor-vs-direct-exchange-decision-matrix)
4. [Licensing & Onboarding Checklist](#licensing--onboarding-checklist)
5. [Normalized Event Schema](#normalized-event-schema)
6. [Redis Key Design](#redis-key-design)
7. [Kafka / NATS Topic Design](#kafka--nats-topic-design)
8. [WebSocket Subscription Protocol](#websocket-subscription-protocol)
9. [Database Schema Overview](#database-schema-overview)
10. [Deployment Topologies](#deployment-topologies)
11. [Cost Optimization Strategy](#cost-optimization-strategy)
12. [Compliance & Audit Requirements](#compliance--audit-requirements)
13. [Fallback & Degraded Mode Strategy](#fallback--degraded-mode-strategy)
14. [Monitoring Dashboard Spec](#monitoring-dashboard-spec)

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         DATA SOURCES                                     │
│  ┌──────────────────┐         ┌──────────────────────────────────────┐  │
│  │  AUTHORIZED VENDOR│         │  DIRECT EXCHANGE (Enterprise Only)   │  │
│  │  (Recommended)    │         │                                      │  │
│  │ TrueData/Global   │         │ NSE Colo / Leased Line / Multicast   │  │
│  │ Datafeeds / Dhan  │         │ BSE Colo / Dedicated POP             │  │
│  │ WebSocket/TCP/REST│         │ C++/Java/Rust low-latency parser     │  │
│  └────────┬─────────┘         └─────────────┬────────────────────────┘  │
└───────────┼───────────────────────────────── ┼──────────────────────────┘
            │                                  │
            ▼                                  ▼
┌───────────────────────────────────────────────────────────┐
│                   FEED ADAPTER LAYER                        │
│  ┌──────────────────┐  ┌──────────────┐  ┌─────────────┐  │
│  │WebSocketVendor   │  │SftpSnapshot  │  │DirectExchange│  │
│  │Adapter           │  │Adapter       │  │Adapter       │  │
│  └────────┬─────────┘  └──────┬───────┘  └──────┬──────┘  │
│           └──────────────────┬┘                 │          │
│                              ▼                  │          │
│                    ┌─────────────────┐           │          │
│                    │   NORMALIZER    │◄──────────┘          │
│                    │ (canonical      │                       │
│                    │  event schema)  │                       │
│                    └────────┬────────┘                      │
└─────────────────────────────┼─────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    MESSAGE BUS                               │
│              (Kafka / NATS / Redis Streams)                  │
│  Topics: market.quotes  market.depth  market.index           │
│          market.ohlc    market.status  market.alerts         │
└──┬─────────────────────┬──────────────────────┬────────────┘
   │                     │                      │
   ▼                     ▼                      ▼
┌──────────┐    ┌────────────────┐    ┌──────────────────┐
│  REDIS   │    │  TIMESERIES DB │    │  ALERT ENGINE    │
│  CACHE   │    │ TimescaleDB /  │    │  (price/volume/  │
│ (latest  │    │ ClickHouse     │    │   OI triggers)   │
│  quotes) │    │ (OHLC bars,    │    └───────┬──────────┘
└──────────┘    │  raw ticks)    │            │
                └────────────────┘            ▼
                                    ┌──────────────────┐
                                    │ NOTIFICATION SVC  │
                                    │ email/push/webhook│
                                    └──────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│               WEBSOCKET / SSE FANOUT GATEWAY                 │
│  Channel model:                                              │
│    quotes:NSE:RELIANCE   depth:NSE:RELIANCE                 │
│    index:NSE:NIFTY50     movers:NSE:gainers                 │
│    portfolio:user:123    feed:status                        │
│  Entitlement check per subscription                          │
│  Throttle: max N subscriptions per session                   │
└──────────────────────────────┬──────────────────────────────┘
                               │
               ┌───────────────┼───────────────┐
               ▼               ▼               ▼
          ┌─────────┐    ┌──────────┐    ┌──────────┐
          │  WEB    │    │  MOBILE  │    │ INTERNAL │
          │  APP    │    │  APP     │    │ TERMINAL │
          └─────────┘    └──────────┘    └──────────┘
```

---

## Feed Type Decision Matrix

| Use Case | Feed Type | Level | Typical License Cost |
|----------|-----------|-------|---------------------|
| Homepage ticker / broad market summary | Snapshot | Level 1 (15-min delayed) | Lowest |
| Public watchlist (anonymous users) | Snapshot | Level 1 (15-min delayed) | Lowest |
| Logged-in user watchlist | Live | Level 1 | Low |
| Market overview page | Live | Level 1 | Low |
| Quote detail page | Live | Level 1 | Low |
| Portfolio valuation | Live | Level 1 | Low |
| Screener / market movers | Live | Level 1 | Low |
| Order-book / market depth widget | Live | Level 2 (5-level depth) | Medium |
| Advanced depth / iceberg detection | Live | Level 3 (20-level depth) | Higher |
| Full tape / microstructure analysis | Tick-by-tick | All trades + quotes | High |
| Institutional backtesting | Tick-by-tick | Historical ticks | High |
| Options analytics (real-time Greeks) | Live | Level 1 F&O + snapshots | Medium |
| Algo trading signals | Live | Level 1 or tick | High |
| Editorial/news pages | Delayed | Level 1 (15-min delayed) | Lowest |

**Recommendation:** Start with Level 1 live + 15-min delayed for anonymous users. Add Level 2 only for depth pages behind a paywall or premium tier.

---

## Vendor vs Direct Exchange Decision Matrix

| Factor | Authorized Vendor (Path A) | Direct Exchange / Colo (Path B) |
|--------|---------------------------|--------------------------------|
| **Setup time** | Days to weeks | 3–6 months minimum |
| **Cost** | Monthly subscription | Capital + monthly + colo fees |
| **Latency** | 50ms–500ms typical | Sub-1ms possible |
| **Segments** | All (via single feed) | Per segment per connection |
| **Compliance** | Vendor handles exchange licensing | Full exchange membership required |
| **Infra burden** | Minimal (managed) | High (dedicated line, NOC) |
| **Redundancy** | Vendor-managed | Your responsibility |
| **Best for** | Consumer apps, fintech products | HFT, prop desks, institution |
| **Examples** | TrueData, Global Datafeeds, Dhan | NSE colo, BSE POP |

**Recommendation:** Use Path A (authorized vendor) for all consumer-facing and analytics products. Reserve Path B for ultra-low-latency institutional products.

---

## Licensing & Onboarding Checklist

### Step 1: Use Case Classification
- [ ] Internal terminal (no redistribution)
- [ ] Website public display (redistribution to anonymous users)
- [ ] Mobile app display (redistribution to app users)
- [ ] White-label or resale to third parties
- [ ] Algorithmic/quantitative analytics (not for display)
- [ ] Alert generation service

### Step 2: Display vs Redistribution
- [ ] Display only (lower fee tier)
- [ ] Redistribution to paying customers (higher tier, device/user entitlement fees)
- [ ] Commercial resale (separate exchange agreement required)

### Step 3: Exchange Segments Needed
- [ ] NSE Capital Market (equities, ETFs)
- [ ] NSE F&O (index and stock futures/options)
- [ ] NSE Currency Derivatives
- [ ] NSE Debt Market
- [ ] BSE Cash (equities)
- [ ] BSE Derivatives
- [ ] NSE/BSE Indices (NIFTY50, SENSEX, etc.)
- [ ] Mutual Fund NAVs (AMFI, not exchange-sourced)

### Step 4: Feed Level Selection
- [ ] Level 1 (last price, OHLC, volume, best bid/ask)
- [ ] Level 2 (5-level market depth)
- [ ] Level 3 (20-level market depth)
- [ ] Tick-by-tick (all trades)
- [ ] 1-min / 5-min / 15-min snapshots
- [ ] 15-min delayed (public display)

### Step 5: Legal and Commercial
- [ ] Sign Data Subscription Agreement with vendor or exchange
- [ ] Obtain display license (if redistributing)
- [ ] Confirm per-device or per-user entitlement model
- [ ] Agree on data retention and deletion policies
- [ ] Confirm redistribution rights (if exposing via API to third parties)
- [ ] Confirm allowed geographies for data display

### Step 6: Reference Data Collection
- [ ] Symbol/instrument master file (updated daily via SFTP or API)
- [ ] ISIN mapping table
- [ ] Lot size, tick size, circuit limits per instrument
- [ ] Expiry calendar for F&O
- [ ] Exchange holiday calendar
- [ ] Trading session schedule (preopen, open, auction, close times)
- [ ] Corporate action schedule (bonus, split, dividend ex-dates)
- [ ] Index constituent lists

### Step 7: Entitlement Architecture
- [ ] Define whether each device counts separately (device entitlement)
- [ ] Define whether each logged-in user counts (user entitlement)
- [ ] Implement entitlement ledger in your platform
- [ ] Ensure audit logging of all entitlement grants
- [ ] Implement kill switch to terminate data for a user/device

---

## Normalized Event Schema

```typescript
interface NormalizedMarketEvent {
  // Identity
  exchange: "NSE" | "BSE";
  segment: "CM" | "FO" | "CD" | "DEBT" | "INDEX" | "MF";
  instrument_id: string;        // internal UUID
  vendor_token: string;         // raw vendor symbol/token
  symbol: string;               // e.g. RELIANCE
  series: string;               // EQ, BE, N, etc.
  isin?: string;
  expiry?: string;              // ISO date, F&O only
  strike?: number;              // F&O only
  option_type?: "CE" | "PE";   // F&O only

  // Event type
  event_type: "quote" | "trade" | "depth" | "ohlc" | "status" | "index";

  // Price data
  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  prev_close: number;
  change: number;
  change_pct: number;
  vwap?: number;

  // Volume and OI
  volume: number;
  total_buy_qty?: number;
  total_sell_qty?: number;
  oi?: number;                  // Open Interest (F&O)
  oi_change?: number;

  // Depth (Level 2/3)
  bid?: Array<{ price: number; qty: number; orders: number }>;
  ask?: Array<{ price: number; qty: number; orders: number }>;

  // Circuit limits
  upper_circuit?: number;
  lower_circuit?: number;

  // Timestamps
  last_trade_time: string;      // ISO 8601
  exchange_timestamp: string;   // ISO 8601
  ingested_at: string;          // ISO 8601

  // Feed metadata
  market_status: "preopen" | "open" | "auction" | "closed" | "halted" | "holiday";
  feed_type: "live" | "delayed" | "snapshot";
  vendor_id: string;            // which vendor/path produced this
  sequence_no?: number;         // vendor sequence for gap detection
  is_stale?: boolean;           // flagged if no update within SLA
}
```

---

## Redis Key Design

```
# Latest quote snapshot
quote:{exchange}:{symbol}          → JSON (NormalizedMarketEvent)
quote:{exchange}:{symbol}:ts       → Unix ms timestamp (for staleness check)

# Market depth
depth:{exchange}:{symbol}          → JSON {bid[], ask[]}

# Index
index:{exchange}:{index_name}      → JSON {ltp, change, change_pct, ...}

# Market movers (sorted sets — score = change_pct)
movers:{exchange}:gainers          → ZSET (symbol, change_pct desc)
movers:{exchange}:losers           → ZSET (symbol, change_pct asc)
movers:{exchange}:active           → ZSET (symbol, volume desc)

# Feed status
feed:status:{vendor_id}            → JSON {connected, last_heartbeat, lag_ms}

# Instrument master lookup
instrument:{exchange}:{symbol}     → JSON (full instrument metadata)
isin_map:{isin}                    → "{exchange}:{symbol}"

# Entitlement cache (TTL 5 min)
entitlement:{user_id}:{exchange}:{level}  → "1" (granted) or missing (denied)

# Subscription tracking
ws:subs:{connection_id}            → SET of channel strings
```

---

## Kafka / NATS Topic Design

```
# Raw ingest (from adapter, pre-normalization)
raw.nse.cm          # NSE Capital Market raw messages
raw.nse.fo          # NSE F&O raw messages
raw.bse.cm          # BSE Capital Market raw messages

# Normalized events (post-normalization)
market.quotes       # All L1 quote updates (key = exchange:symbol)
market.depth        # All L2/L3 depth updates
market.trades       # Individual trade ticks
market.ohlc         # Completed OHLC bars (1m/5m/15m/1d)
market.index        # Index updates
market.status       # Market open/close/halt events

# Alert engine input (subset of market.quotes + market.trades)
alerts.triggers     # Evaluated alerts ready for delivery

# Candle builder input
candles.input       # Same as market.quotes, consumed by candle builder

# Dead letter / errors
dlq.parse_errors    # Unparseable messages for investigation
dlq.gap_detected    # Sequence gap notifications

# Operational
ops.feed_status     # Heartbeat and lag events per vendor
ops.entitlement     # Entitlement grant/revoke audit events
```

**Partition Strategy:**
- `market.quotes` — partition by `exchange:symbol` hash (ensures ordering per instrument)
- `market.depth` — same as quotes
- `market.ohlc` — partition by interval type + instrument
- Retention: raw/normalized topics 7 days; OHLC bars 90 days

---

## WebSocket Subscription Protocol

### Client → Server Messages

```jsonc
// Subscribe to channels
{
  "action": "subscribe",
  "channels": [
    "quotes:NSE:RELIANCE",
    "quotes:NSE:TCS",
    "depth:NSE:RELIANCE",
    "index:NSE:NIFTY50",
    "movers:NSE:gainers"
  ],
  "token": "JWT_ACCESS_TOKEN"
}

// Unsubscribe
{
  "action": "unsubscribe",
  "channels": ["depth:NSE:RELIANCE"]
}

// Heartbeat ping
{
  "action": "ping",
  "ts": 1700000000000
}
```

### Server → Client Messages

```jsonc
// Subscription acknowledgement
{
  "type": "subscribed",
  "channels": ["quotes:NSE:RELIANCE"],
  "denied": ["depth:NSE:RELIANCE"],   // entitlement denied
  "ts": 1700000000000
}

// Quote update
{
  "type": "quote",
  "channel": "quotes:NSE:RELIANCE",
  "data": { /* NormalizedMarketEvent */ },
  "feed_type": "live"
}

// Depth update
{
  "type": "depth",
  "channel": "depth:NSE:RELIANCE",
  "data": { "bid": [...], "ask": [...] },
  "feed_type": "live"
}

// Mover update (bulk, every 5s)
{
  "type": "movers",
  "channel": "movers:NSE:gainers",
  "data": [{ "symbol": "XYZ", "change_pct": 4.5, "ltp": 1234 }, ...]
}

// Feed status change
{
  "type": "feed_status",
  "channel": "feed:status",
  "data": {
    "vendor_id": "truedata",
    "status": "degraded",       // connected|degraded|delayed|disconnected
    "message": "Reconnecting to vendor feed",
    "ts": 1700000000000
  }
}

// Error (entitlement or protocol)
{
  "type": "error",
  "code": "ENTITLEMENT_DENIED",
  "message": "Level 2 depth requires premium subscription",
  "channel": "depth:NSE:RELIANCE"
}

// Pong
{
  "type": "pong",
  "ts": 1700000000000
}

// Stale symbol notification
{
  "type": "stale",
  "channel": "quotes:NSE:RELIANCE",
  "last_update": "2024-01-15T09:45:00.000Z",
  "sla_seconds": 30
}
```

---

## Database Schema Overview

See `schema.sql` for full DDL. Key tables:

| Table | Purpose | Storage |
|-------|---------|---------|
| `instruments` | Symbol master, ISIN map | PostgreSQL |
| `exchange_sessions` | Trading calendar, session times | PostgreSQL |
| `corporate_actions` | Bonus, split, dividend ex-dates | PostgreSQL |
| `quote_snapshots` | Latest quote per instrument (cold backup) | PostgreSQL |
| `ohlc_bars` | 1m/5m/15m/1d bars | TimescaleDB hypertable |
| `raw_ticks` | Optional tick storage (selected instruments) | TimescaleDB |
| `market_status_log` | Open/close/halt events | PostgreSQL |
| `user_entitlements` | What each user is licensed for | PostgreSQL |
| `entitlement_audit` | Immutable grant/revoke log | PostgreSQL |
| `alert_definitions` | User-configured alerts | PostgreSQL |
| `alert_events` | Triggered alert history | PostgreSQL |
| `vendor_config` | Vendor credentials and endpoints | PostgreSQL (encrypted) |
| `feed_ingestion_log` | Per-vendor latency and gap metrics | PostgreSQL |

---

## Deployment Topologies

### Topology A: Cloud Mode (Vendor-fed, Recommended)

```
                    ┌──────────────────┐
                    │  AUTHORIZED      │
                    │  DATA VENDOR     │
                    │  (TrueData, etc) │
                    └────────┬─────────┘
                             │ WebSocket / TCP (TLS)
                             ▼
┌────────────────────────────────────────────────────┐
│                  CLOUD VPC                          │
│                                                    │
│  ┌──────────────────────────────────────────────┐  │
│  │ Feed Adapter Service (Node.js / Go)           │  │
│  │ - Connects to vendor                          │  │
│  │ - Parses and normalizes                       │  │
│  │ - Publishes to Kafka                          │  │
│  └──────────────────┬───────────────────────────┘  │
│                     │                              │
│  ┌──────────────────▼───────────────────────────┐  │
│  │ KAFKA CLUSTER (3-broker, multi-AZ)            │  │
│  └──┬─────────────────────────────────┬─────────┘  │
│     │                                 │             │
│  ┌──▼──────────────┐    ┌─────────────▼──────────┐ │
│  │ REDIS CLUSTER   │    │ Consumer Services:      │ │
│  │ (quote cache,   │    │ - Candle Builder        │ │
│  │  depth, movers) │    │ - Alert Engine          │ │
│  └─────────────────┘    │ - TimescaleDB Writer    │ │
│                         └─────────────────────────┘ │
│  ┌────────────────────────────────────────────────┐ │
│  │ WebSocket Gateway (horizontally scalable)       │ │
│  │ - Reads from Redis pub/sub                      │ │
│  │ - Checks entitlements                           │ │
│  │ - Fans out to N client connections              │ │
│  └────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────┐ │
│  │ REST API Service                                │ │
│  │ GET /quotes  GET /chart  GET /depth  GET /movers│ │
│  └────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────┘
                             │
                    ┌────────┴──────────┐
                    │   CDN / API GW    │
                    │  (Auth, Rate Lmt) │
                    └────────┬──────────┘
                             │
                    ┌────────┴──────────┐
                    │  Client Apps      │
                    │  Web / Mobile     │
                    └───────────────────┘
```

### Topology B: Enterprise / Direct Exchange Mode

```
┌──────────────────────────────┐
│  NSE COLO / LEASED LINE      │
│  Multicast feed reception    │
│  C++/Rust low-latency parser │
│  UDP multicast → local ring  │
└──────────────┬───────────────┘
               │ Private Line / MPLS
               ▼
┌──────────────────────────────┐
│  DISTRIBUTION BRIDGE (colo)  │
│  - Gap detection             │
│  - Sequence validation       │
│  - Publishes to private Kafka │
└──────────────┬───────────────┘
               │ Secure private connectivity
               ▼
┌──────────────────────────────┐
│  CLOUD APP LAYER             │
│  (same as Topology A         │
│   from Kafka onwards)        │
└──────────────────────────────┘
```

---

## Cost Optimization Strategy

| User Tier | Feed Delivered | Implementation |
|-----------|---------------|----------------|
| Anonymous / public | 15-min delayed Level 1 | Static snapshots from Redis, refreshed every 15 min via SFTP or snapshot API |
| Logged-in free | Live Level 1, top 100 instruments | Subscribe to live feed, serve from Redis cache |
| Logged-in premium | Live Level 1, all instruments + Level 2 depth | Full Redis cache + depth subscription |
| Internal/pro | Live Level 1 + 2 + tick data | Full Kafka pipeline |

**Key principle:** Vendor entitlement fees are often per device/user. Track active subscriptions and release entitlements for idle sessions.

---

## Compliance & Audit Requirements

1. **Source tagging** — Every quote in API response includes `feed_type` (live/delayed/snapshot) and `vendor_id`
2. **UI disclaimer** — All pages display: "Market data provided by [Vendor]. Prices may be delayed. Not for trading."
3. **Entitlement ledger** — Immutable log of every grant and revoke event per user/device
4. **Redistribution controls** — Kill switch per user/device to halt data delivery instantly
5. **Data retention** — Follow vendor contract terms (typically 5–7 year retention for audit)
6. **Symbol attribution** — Display NSE/BSE exchange identifier on all quotes
7. **Audit logs** — All configuration changes to vendor credentials or entitlements are logged with actor identity and timestamp

---

## Fallback & Degraded Mode Strategy

```
LIVE ──(feed disconnect)──► DEGRADED
  - Serve last-known Redis cache
  - Show "Data as of HH:MM:SS" timestamp
  - Show amber status indicator in UI

DEGRADED ──(>5 min offline)──► DELAYED
  - Switch to 15-min delayed SFTP snapshot
  - Show "Prices delayed 15+ minutes" banner
  - Alert ops team via PagerDuty

DELAYED ──(snapshot unavailable)──► OFFLINE
  - Show last-known EOD prices
  - Show red "Market data unavailable" banner
  - Hide depth widgets entirely
```

---

## Monitoring Dashboard Spec

| Metric | Alert Threshold | Visualization |
|--------|----------------|---------------|
| Feed ingestion lag (ms) | > 500ms = warning, > 2000ms = critical | Time-series line chart |
| WebSocket fanout lag (ms) | > 200ms = warning | Time-series |
| Stale instrument count | > 0 during market hours | Counter with list |
| Disconnect count (last 1h) | > 3 = warning | Counter |
| Kafka consumer lag | > 1000 messages = warning | Bar chart per topic |
| Redis memory usage | > 80% = warning | Gauge |
| Active WS connections | — | Counter (capacity planning) |
| Entitlement grants/sec | — | Rate chart |
| Alert evaluations/sec | — | Rate chart |
| Parse errors/min | > 0 = investigate | Counter |
| Sequence gaps detected | > 0 = critical | Counter with gaps list |

**Suggested stack:** Prometheus + Grafana. Export metrics via `/metrics` endpoint on each service.
