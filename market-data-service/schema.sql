-- ============================================================
-- Market Data Service — PostgreSQL / TimescaleDB schema
-- Apply once on a fresh database:
--   psql $DATABASE_URL -f schema.sql
--
-- Requires TimescaleDB extension for ohlc_bars hypertable.
-- If running plain PostgreSQL (no TimescaleDB), comment out
-- the SELECT create_hypertable(...) calls.
-- ============================================================

-- Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;

-- ============================================================
-- instruments — symbol master (loaded by SymbolMasterService)
-- ============================================================
CREATE TABLE IF NOT EXISTS instruments (
  instrument_id  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  exchange       TEXT        NOT NULL,          -- NSE | BSE
  segment        TEXT        NOT NULL,          -- CM | FO | CDS | COM
  symbol         TEXT        NOT NULL,
  name           TEXT        NOT NULL,
  series         TEXT        NOT NULL DEFAULT 'EQ',
  isin           TEXT,
  lot_size       NUMERIC     NOT NULL DEFAULT 1,
  tick_size      NUMERIC     NOT NULL DEFAULT 0.05,
  expiry         DATE,
  strike         NUMERIC,
  option_type    TEXT,                          -- CE | PE | NULL
  underlying     TEXT,
  sector         TEXT,
  industry       TEXT,
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  vendor_token   JSONB       NOT NULL DEFAULT '{}',  -- {"truedata": "1234", "globaldatafeeds": "5678"}
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_instruments_exchange_symbol
  ON instruments(exchange, symbol) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_instruments_isin ON instruments(isin) WHERE isin IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_instruments_name ON instruments USING GIN(to_tsvector('english', name));

-- ============================================================
-- ohlc_bars — TimescaleDB hypertable for OHLCV candles
-- ============================================================
CREATE TABLE IF NOT EXISTS ohlc_bars (
  instrument_id  TEXT        NOT NULL,
  exchange       TEXT        NOT NULL,
  symbol         TEXT        NOT NULL,
  resolution     TEXT        NOT NULL,  -- 1s | 1m | 5m | 15m | 30m | 1h | 1d
  open_time      TIMESTAMPTZ NOT NULL,
  open           NUMERIC     NOT NULL,
  high           NUMERIC     NOT NULL,
  low            NUMERIC     NOT NULL,
  close          NUMERIC     NOT NULL,
  volume         BIGINT      NOT NULL DEFAULT 0,
  vwap           NUMERIC,
  ticks          INT         NOT NULL DEFAULT 1,
  PRIMARY KEY (exchange, symbol, resolution, open_time)
);

-- TimescaleDB hypertable — partition by open_time weekly
SELECT create_hypertable('ohlc_bars', 'open_time',
  chunk_time_interval => INTERVAL '1 week',
  if_not_exists => TRUE
);

-- Retention: keep tick bars 7 days, minute bars 90 days, daily bars 10 years
SELECT add_retention_policy('ohlc_bars', INTERVAL '10 years', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_ohlc_symbol_res_time
  ON ohlc_bars(exchange, symbol, resolution, open_time DESC);

-- Continuous aggregate for daily candles from 1m bars
CREATE MATERIALIZED VIEW IF NOT EXISTS ohlc_daily
WITH (timescaledb.continuous) AS
SELECT
  exchange, symbol,
  time_bucket('1 day', open_time) AS day,
  FIRST(open,  open_time) AS open,
  MAX(high)               AS high,
  MIN(low)                AS low,
  LAST(close,  open_time) AS close,
  SUM(volume)             AS volume,
  SUM(vwap * volume) / NULLIF(SUM(volume), 0) AS vwap
FROM ohlc_bars
WHERE resolution = '1m'
GROUP BY exchange, symbol, day
WITH NO DATA;

-- ============================================================
-- alert_definitions
-- ============================================================
CREATE TABLE IF NOT EXISTS alert_definitions (
  alert_id          UUID    PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           TEXT    NOT NULL,
  instrument_id     TEXT    NOT NULL,
  exchange          TEXT    NOT NULL,
  symbol            TEXT    NOT NULL,
  condition_type    TEXT    NOT NULL,  -- price_above | price_below | change_pct_above | change_pct_below | volume_spike | high_52w | low_52w
  threshold         NUMERIC NOT NULL,
  cooldown_seconds  INT     NOT NULL DEFAULT 300,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_user ON alert_definitions(user_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_alerts_symbol ON alert_definitions(exchange, symbol) WHERE is_active;

-- ============================================================
-- alert_triggers — immutable audit log of every fired alert
-- ============================================================
CREATE TABLE IF NOT EXISTS alert_triggers (
  id              BIGSERIAL   PRIMARY KEY,
  alert_id        UUID        NOT NULL REFERENCES alert_definitions(alert_id),
  user_id         TEXT        NOT NULL,
  symbol          TEXT        NOT NULL,
  exchange        TEXT        NOT NULL,
  condition_type  TEXT        NOT NULL,
  threshold       NUMERIC     NOT NULL,
  actual_value    NUMERIC     NOT NULL,
  message         TEXT,
  triggered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_triggers_user_time ON alert_triggers(user_id, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_triggers_alert ON alert_triggers(alert_id, triggered_at DESC);

-- ============================================================
-- user_entitlements
-- ============================================================
CREATE TABLE IF NOT EXISTS user_entitlements (
  user_id     TEXT        PRIMARY KEY,
  level       TEXT        NOT NULL DEFAULT 'DELAYED',  -- DELAYED | L1 | L2 | L3 | TICK
  expires_at  TIMESTAMPTZ,
  granted_by  TEXT        NOT NULL,
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes       TEXT,
  CONSTRAINT valid_level CHECK (level IN ('DELAYED','L1','L2','L3','TICK'))
);

-- ============================================================
-- entitlement_audit — immutable log of every entitlement change
-- ============================================================
CREATE TABLE IF NOT EXISTS entitlement_audit (
  id          BIGSERIAL   PRIMARY KEY,
  user_id     TEXT        NOT NULL,
  action      TEXT        NOT NULL,      -- grant | revoke | expire
  from_level  TEXT        NOT NULL,
  to_level    TEXT        NOT NULL,
  changed_by  TEXT        NOT NULL,
  reason      TEXT,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ent_audit_user ON entitlement_audit(user_id, changed_at DESC);

-- ============================================================
-- feed_ingestion_log — compliance record of all feed sessions
-- ============================================================
CREATE TABLE IF NOT EXISTS feed_ingestion_log (
  id              BIGSERIAL   PRIMARY KEY,
  vendor_id       TEXT        NOT NULL,
  session_start   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  session_end     TIMESTAMPTZ,
  messages_in     BIGINT      NOT NULL DEFAULT 0,
  parse_errors    INT         NOT NULL DEFAULT 0,
  reconnects      INT         NOT NULL DEFAULT 0,
  max_lag_ms      INT         NOT NULL DEFAULT 0,
  avg_lag_ms      NUMERIC,
  notes           TEXT
);

CREATE INDEX IF NOT EXISTS idx_ingestion_vendor ON feed_ingestion_log(vendor_id, session_start DESC);

-- ============================================================
-- Seed data: default instrument rows (add real data via ETL)
-- ============================================================
INSERT INTO instruments (exchange, segment, symbol, name, series, isin, lot_size, tick_size, sector, vendor_token)
VALUES
  ('NSE','CM','RELIANCE', 'Reliance Industries Ltd',    'EQ','INE002A01018',1,0.05,'Energy',        '{"truedata":"2885"}'),
  ('NSE','CM','TCS',      'Tata Consultancy Services',  'EQ','INE467B01029',1,0.05,'Technology',     '{"truedata":"11536"}'),
  ('NSE','CM','INFY',     'Infosys Ltd',                'EQ','INE009A01021',1,0.05,'Technology',     '{"truedata":"1594"}'),
  ('NSE','CM','HDFCBANK', 'HDFC Bank Ltd',              'EQ','INE040A01034',1,0.05,'Banking',        '{"truedata":"1333"}'),
  ('NSE','CM','ICICIBANK','ICICI Bank Ltd',             'EQ','INE090A01021',1,0.05,'Banking',        '{"truedata":"4963"}'),
  ('NSE','CM','HINDUNILVR','Hindustan Unilever Ltd',    'EQ','INE030A01027',1,0.05,'FMCG',           '{"truedata":"1394"}'),
  ('NSE','CM','ITC',      'ITC Ltd',                    'EQ','INE154A01025',1,0.05,'FMCG',           '{"truedata":"1660"}'),
  ('NSE','CM','SBIN',     'State Bank of India',        'EQ','INE062A01020',1,0.05,'Banking',        '{"truedata":"3045"}'),
  ('NSE','CM','BAJFINANCE','Bajaj Finance Ltd',         'EQ','INE296A01024',1,0.05,'Finance',        '{"truedata":"317"}'),
  ('NSE','CM','WIPRO',    'Wipro Ltd',                  'EQ','INE075A01022',1,0.05,'Technology',     '{"truedata":"3787"}'),
  ('BSE','CM','RELIANCE', 'Reliance Industries Ltd',    'A', 'INE002A01018',1,0.05,'Energy',         '{"truedata":"500325"}'),
  ('BSE','CM','TCS',      'Tata Consultancy Services',  'A', 'INE467B01029',1,0.05,'Technology',     '{"truedata":"532540"}'),
  ('BSE','CM','INFY',     'Infosys Ltd',                'A', 'INE009A01021',1,0.05,'Technology',     '{"truedata":"500209"}'),
  ('BSE','CM','HDFCBANK', 'HDFC Bank Ltd',              'A', 'INE040A01034',1,0.05,'Banking',        '{"truedata":"500180"}'),
  ('BSE','CM','ICICIBANK','ICICI Bank Ltd',             'A', 'INE090A01021',1,0.05,'Banking',        '{"truedata":"532174"}')
ON CONFLICT DO NOTHING;
