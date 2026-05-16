// ============================================================
// Core domain types for the market data platform
// ============================================================

export type Exchange = "NSE" | "BSE";
export type Segment  = "CM" | "FO" | "CD" | "DEBT" | "INDEX" | "MF";
export type OptionType = "CE" | "PE";
export type MarketStatus = "preopen" | "open" | "auction" | "closed" | "halted" | "holiday";
export type FeedType = "live" | "delayed" | "snapshot";
export type EventType = "quote" | "trade" | "depth" | "ohlc" | "status" | "index";
export type Resolution = "1s" | "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "1d";
export type EntitlementLevel = "L1" | "L2" | "L3" | "TICK" | "DELAYED";

// ── Normalized market event (canonical schema) ───────────────
export interface NormalizedMarketEvent {
  exchange: Exchange;
  segment: Segment;
  instrument_id: string;
  vendor_token: string;
  symbol: string;
  series: string;
  isin?: string;
  expiry?: string;
  strike?: number;
  option_type?: OptionType;

  event_type: EventType;

  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  prev_close: number;
  change: number;
  change_pct: number;
  vwap?: number;

  volume: number;
  total_buy_qty?: number;
  total_sell_qty?: number;
  oi?: number;
  oi_change?: number;

  bid?: DepthLevel[];
  ask?: DepthLevel[];

  upper_circuit?: number;
  lower_circuit?: number;

  last_trade_time: string;
  exchange_timestamp: string;
  ingested_at: string;

  market_status: MarketStatus;
  feed_type: FeedType;
  vendor_id: string;
  sequence_no?: number;
  is_stale?: boolean;
}

export interface DepthLevel {
  price: number;
  qty: number;
  orders: number;
}

// ── Instrument / symbol master ───────────────────────────────
export interface Instrument {
  instrument_id: string;
  exchange: Exchange;
  segment: Segment;
  symbol: string;
  name: string;
  series: string;
  isin?: string;
  lot_size: number;
  tick_size: number;
  expiry?: string;
  strike?: number;
  option_type?: OptionType;
  underlying?: string;
  sector?: string;
  industry?: string;
  is_active: boolean;
  vendor_token: Record<string, string>; // { truedata: "123", globaldatafeeds: "456" }
}

// ── OHLC bar ─────────────────────────────────────────────────
export interface OHLCBar {
  instrument_id: string;
  exchange: Exchange;
  symbol: string;
  resolution: Resolution;
  open_time: string;       // bar open time (ISO 8601)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi?: number;
  vwap?: number;
  ticks: number;           // number of ticks in this bar
}

// ── Alert definitions ────────────────────────────────────────
export type AlertConditionType =
  | "price_above"
  | "price_below"
  | "change_pct_above"
  | "change_pct_below"
  | "volume_spike"
  | "high_52w"
  | "low_52w";

export interface AlertDefinition {
  alert_id: string;
  user_id: string;
  instrument_id: string;
  exchange: Exchange;
  symbol: string;
  condition_type: AlertConditionType;
  threshold: number;
  cooldown_seconds?: number;
  is_active: boolean;
}

export interface AlertTrigger {
  alert_id: string;
  user_id: string;
  symbol: string;
  exchange: Exchange;
  condition_type: AlertConditionType;
  threshold: number;
  actual_value: number;
  message: string;
  triggered_at: string;
}

// ── Entitlement ──────────────────────────────────────────────
export interface UserEntitlement {
  user_id: string;
  level: EntitlementLevel;
  granted_at: string;
  expires_at?: string;
  granted_by: string;
  notes?: string;
}

// ── Feed status ───────────────────────────────────────────────
export interface FeedStatus {
  vendor_id: string;
  status: "connected" | "degraded" | "delayed" | "disconnected";
  message?: string;
  last_heartbeat: string;
  lag_ms?: number;
  reconnect_count: number;
  ts: string;
}

// ── WebSocket protocol messages ───────────────────────────────
export interface WsClientMessage {
  action: "subscribe" | "unsubscribe" | "ping" | "auth";
  channels?: string[];
  token?: string;
  ts?: number;
}

export type WsServerMessage =
  | WsSubscribedMsg
  | WsQuoteMsg
  | WsDepthMsg
  | WsMoversMsg
  | WsOHLCMsg
  | WsFeedStatusMsg
  | WsAlertMsg
  | WsErrorMsg
  | WsPongMsg
  | WsStaleMsg;

export interface WsSubscribedMsg {
  type: "subscribed";
  channels: string[];
  denied: string[];
  ts: number;
}
export interface WsQuoteMsg {
  type: "quote";
  channel: string;
  data: NormalizedMarketEvent;
  feed_type: FeedType;
}
export interface WsDepthMsg {
  type: "depth";
  channel: string;
  data: { bid: DepthLevel[]; ask: DepthLevel[] };
  feed_type: FeedType;
}
export interface WsOHLCMsg {
  type: "ohlc";
  channel: string;
  data: OHLCBar;
}
export interface WsMoversMsg {
  type: "movers";
  channel: string;
  data: Array<{ symbol: string; change_pct: number }>;
}
export interface WsFeedStatusMsg {
  type: "feed_status";
  channel: "feed:status";
  data: FeedStatus;
}
export interface WsAlertMsg {
  type: "alert";
  channel: string;
  data: AlertTrigger;
}
export interface WsErrorMsg {
  type: "error";
  code: string;
  message: string;
  channel?: string;
}
export interface WsPongMsg {
  type: "pong";
  ts: number;
}
export interface WsStaleMsg {
  type: "stale";
  channel: string;
  last_update: string;
  sla_seconds: number;
}

// ── Vendor raw message (opaque — adapter handles decoding) ────
export type RawVendorMessage = Buffer | string | Record<string, unknown>;

// ── Ingestion metrics ─────────────────────────────────────────
export interface IngestionMetrics {
  vendor_id: string;
  messages_received: number;
  parse_errors: number;
  sequence_gaps: number;
  last_sequence_no: number;
  avg_lag_ms: number;
  max_lag_ms: number;
  ts: string;
}
