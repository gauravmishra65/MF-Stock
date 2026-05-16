import type { RawVendorMessage, NormalizedMarketEvent, FeedStatus, IngestionMetrics } from "../types/index.js";

// ============================================================
// Pluggable vendor adapter interface
// Swap vendors without rewriting the platform — implement this
// interface for each data provider (TrueData, GlobalDatafeeds,
// Dhan, direct exchange, SFTP snapshot, etc.)
// ============================================================

export interface VendorAdapterConfig {
  vendor_id: string;
  display_name: string;
  ws_url?: string;
  tcp_host?: string;
  tcp_port?: number;
  sftp_host?: string;
  sftp_user?: string;
  sftp_key_path?: string;
  api_key?: string;
  api_secret?: string;
  user_id?: string;
  heartbeat_interval_ms: number;
  reconnect_delay_ms: number;
  max_reconnect_attempts: number;
  staleness_sla_ms: number;      // how long before a symbol is marked stale
}

export type AdapterEventHandler = (event: NormalizedMarketEvent) => void;
export type StatusHandler = (status: FeedStatus) => void;
export type ErrorHandler = (err: Error) => void;

export interface IVendorAdapter {
  readonly vendor_id: string;

  // Lifecycle
  connect(): Promise<void>;
  authenticate(): Promise<void>;
  close(): Promise<void>;

  // Subscription management
  subscribe(instruments: SubscribeRequest[]): Promise<void>;
  unsubscribe(instruments: SubscribeRequest[]): Promise<void>;

  // Internals (called by adapter implementation)
  decode(raw: RawVendorMessage): NormalizedMarketEvent | NormalizedMarketEvent[] | null;
  heartbeat(): void;
  recover(fromSequence?: number): Promise<void>;

  // Event registration
  onData(handler: AdapterEventHandler): void;
  onStatus(handler: StatusHandler): void;
  onError(handler: ErrorHandler): void;

  // Observability
  getStatus(): FeedStatus;
  getMetrics(): IngestionMetrics;
}

export interface SubscribeRequest {
  instrument_id: string;
  vendor_token: string;
  symbol: string;
  exchange: "NSE" | "BSE";
  segment: "CM" | "FO" | "CD" | "DEBT" | "INDEX";
  depth_level?: 1 | 2 | 3;
  include_trades?: boolean;
}
