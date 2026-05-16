import { EventEmitter } from "events";
import pino from "pino";
import type {
  IVendorAdapter, VendorAdapterConfig, SubscribeRequest,
  AdapterEventHandler, StatusHandler, ErrorHandler,
} from "./VendorAdapter.interface.js";
import type {
  NormalizedMarketEvent, FeedStatus, IngestionMetrics, RawVendorMessage,
} from "../types/index.js";

const logger = pino({ name: "BaseVendorAdapter" });

// ============================================================
// Base adapter — handles reconnection loop, heartbeat timer,
// metrics accumulation, and event registration boilerplate.
// Concrete adapters extend this and override connect/decode.
// ============================================================

export abstract class BaseVendorAdapter extends EventEmitter implements IVendorAdapter {
  readonly vendor_id: string;
  protected config: VendorAdapterConfig;

  protected _status: FeedStatus["status"] = "disconnected";
  protected _lastHeartbeat = new Date().toISOString();
  protected _reconnectCount = 0;
  protected _lagSamples: number[] = [];
  protected _metrics: IngestionMetrics;
  protected _heartbeatTimer?: NodeJS.Timeout;
  protected _reconnectTimer?: NodeJS.Timeout;
  protected _subscriptions: Map<string, SubscribeRequest> = new Map();

  constructor(config: VendorAdapterConfig) {
    super();
    this.config = config;
    this.vendor_id = config.vendor_id;
    this._metrics = {
      vendor_id: config.vendor_id,
      messages_received: 0,
      parse_errors: 0,
      sequence_gaps: 0,
      last_sequence_no: 0,
      avg_lag_ms: 0,
      max_lag_ms: 0,
      ts: new Date().toISOString(),
    };
  }

  // ── Event registration ────────────────────────────────────
  onData(handler: AdapterEventHandler): void {
    this.on("data", handler);
  }
  onStatus(handler: StatusHandler): void {
    this.on("status", handler);
  }
  onError(handler: ErrorHandler): void {
    this.on("adapterError", handler);
  }

  // ── Status and metrics ────────────────────────────────────
  getStatus(): FeedStatus {
    return {
      vendor_id: this.vendor_id,
      status: this._status,
      last_heartbeat: this._lastHeartbeat,
      lag_ms: this._metrics.avg_lag_ms,
      reconnect_count: this._reconnectCount,
      ts: new Date().toISOString(),
    };
  }

  getMetrics(): IngestionMetrics {
    const avg = this._lagSamples.length
      ? this._lagSamples.reduce((a, b) => a + b, 0) / this._lagSamples.length
      : 0;
    return { ...this._metrics, avg_lag_ms: Math.round(avg), ts: new Date().toISOString() };
  }

  // ── Abstract methods (concrete adapter must implement) ────
  abstract connect(): Promise<void>;
  abstract authenticate(): Promise<void>;
  abstract close(): Promise<void>;
  abstract subscribe(instruments: SubscribeRequest[]): Promise<void>;
  abstract unsubscribe(instruments: SubscribeRequest[]): Promise<void>;
  abstract decode(raw: RawVendorMessage): NormalizedMarketEvent | NormalizedMarketEvent[] | null;

  // ── Default heartbeat (override if vendor has specific ping format) ──
  heartbeat(): void {
    this._lastHeartbeat = new Date().toISOString();
  }

  // ── Default recovery (override if vendor supports replay) ──
  async recover(_fromSequence?: number): Promise<void> {
    logger.warn({ vendor_id: this.vendor_id }, "Recovery not implemented — reconnecting");
    await this._triggerReconnect();
  }

  // ── Internal helpers ──────────────────────────────────────

  protected _emitEvent(event: NormalizedMarketEvent): void {
    this._metrics.messages_received++;
    const lagMs = Date.now() - new Date(event.exchange_timestamp).getTime();
    this._lagSamples.push(lagMs);
    if (this._lagSamples.length > 1000) this._lagSamples.shift();
    if (lagMs > this._metrics.max_lag_ms) this._metrics.max_lag_ms = lagMs;
    this.emit("data", event);
  }

  protected _emitStatus(status: Partial<FeedStatus>): void {
    const full: FeedStatus = { ...this.getStatus(), ...status };
    this._status = full.status;
    this.emit("status", full);
    logger.info({ vendor_id: this.vendor_id, status: full.status }, "Feed status change");
  }

  protected _emitError(err: Error): void {
    this._metrics.parse_errors++;
    this.emit("adapterError", err);
    logger.error({ vendor_id: this.vendor_id, err }, "Adapter error");
  }

  protected _checkSequenceGap(seq: number): void {
    if (this._metrics.last_sequence_no > 0 && seq !== this._metrics.last_sequence_no + 1) {
      const gap = seq - this._metrics.last_sequence_no - 1;
      this._metrics.sequence_gaps++;
      logger.warn(
        { vendor_id: this.vendor_id, expected: this._metrics.last_sequence_no + 1, got: seq, gap },
        "Sequence gap detected"
      );
    }
    this._metrics.last_sequence_no = seq;
  }

  protected _startHeartbeatTimer(): void {
    this._heartbeatTimer = setInterval(() => {
      this.heartbeat();
    }, this.config.heartbeat_interval_ms);
  }

  protected _stopHeartbeatTimer(): void {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = undefined;
    }
  }

  protected async _triggerReconnect(): Promise<void> {
    if (this._reconnectCount >= this.config.max_reconnect_attempts) {
      this._emitStatus({ status: "disconnected", message: "Max reconnect attempts reached" });
      return;
    }
    this._reconnectCount++;
    this._emitStatus({
      status: "degraded",
      message: `Reconnecting (attempt ${this._reconnectCount})`,
    });
    await new Promise((r) => setTimeout(r, this.config.reconnect_delay_ms));
    try {
      await this.connect();
      await this.authenticate();
      // Re-subscribe all instruments
      const subs = Array.from(this._subscriptions.values());
      if (subs.length) await this.subscribe(subs);
      this._reconnectCount = 0;
      this._emitStatus({ status: "connected", message: "Reconnected successfully" });
    } catch (err) {
      logger.error({ err, attempt: this._reconnectCount }, "Reconnect failed");
      await this._triggerReconnect();
    }
  }
}
