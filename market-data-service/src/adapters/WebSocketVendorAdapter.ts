import WebSocket from "ws";
import pino from "pino";
import { BaseVendorAdapter } from "./BaseVendorAdapter.js";
import type { VendorAdapterConfig, SubscribeRequest } from "./VendorAdapter.interface.js";
import type { NormalizedMarketEvent, RawVendorMessage } from "../types/index.js";

const logger = pino({ name: "WebSocketVendorAdapter" });

// ============================================================
// Generic authorized-vendor WebSocket adapter
// Covers any vendor that delivers data over WebSocket with
// JSON messages (TrueData, Global Datafeeds WebSocket mode,
// Dhan Market Feed, etc.)
//
// Override decode() for vendor-specific payload format.
// Override buildSubscribePayload() for vendor-specific sub format.
// ============================================================

export interface WsVendorAdapterConfig extends VendorAdapterConfig {
  ws_url: string;
  ping_payload?: string;         // vendor-specific ping message
  auth_payload_fn?: (cfg: VendorAdapterConfig) => object;
  subscribe_payload_fn?: (tokens: string[]) => object;
  unsubscribe_payload_fn?: (tokens: string[]) => object;
}

export class WebSocketVendorAdapter extends BaseVendorAdapter {
  protected ws: WebSocket | null = null;
  protected wsConfig: WsVendorAdapterConfig;

  constructor(config: WsVendorAdapterConfig) {
    super(config);
    this.wsConfig = config;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      logger.info({ url: this.wsConfig.ws_url }, "Connecting to vendor WebSocket");
      this.ws = new WebSocket(this.wsConfig.ws_url, {
        handshakeTimeout: 10_000,
      });

      this.ws.once("open", () => {
        logger.info({ vendor_id: this.vendor_id }, "WebSocket connected");
        this._startHeartbeatTimer();
        resolve();
      });

      this.ws.once("error", (err) => {
        logger.error({ err }, "WebSocket connection error");
        reject(err);
      });

      this.ws.on("message", (raw) => {
        this._onRawMessage(raw as Buffer | string);
      });

      this.ws.on("close", (code, reason) => {
        logger.warn({ code, reason: reason.toString() }, "WebSocket closed");
        this._stopHeartbeatTimer();
        this._emitStatus({ status: "degraded", message: `WS closed: ${code}` });
        void this._triggerReconnect();
      });

      this.ws.on("error", (err) => {
        this._emitError(err);
      });
    });
  }

  async authenticate(): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket not open — cannot authenticate");
    }
    const payload = this.wsConfig.auth_payload_fn
      ? this.wsConfig.auth_payload_fn(this.config)
      : { action: "login", api_key: this.config.api_key, user_id: this.config.user_id };

    this._send(payload);
    // Vendor-specific: wait for auth ack is handled via onmessage in subclass
    await new Promise((r) => setTimeout(r, 500));
    this._emitStatus({ status: "connected" });
  }

  async subscribe(instruments: SubscribeRequest[]): Promise<void> {
    for (const inst of instruments) {
      this._subscriptions.set(inst.instrument_id, inst);
    }
    const tokens = instruments.map((i) => i.vendor_token);
    const payload = this.wsConfig.subscribe_payload_fn
      ? this.wsConfig.subscribe_payload_fn(tokens)
      : { action: "subscribe", keys: tokens };
    this._send(payload);
    logger.info({ vendor_id: this.vendor_id, count: instruments.length }, "Subscribed");
  }

  async unsubscribe(instruments: SubscribeRequest[]): Promise<void> {
    for (const inst of instruments) {
      this._subscriptions.delete(inst.instrument_id);
    }
    const tokens = instruments.map((i) => i.vendor_token);
    const payload = this.wsConfig.unsubscribe_payload_fn
      ? this.wsConfig.unsubscribe_payload_fn(tokens)
      : { action: "unsubscribe", keys: tokens };
    this._send(payload);
  }

  async close(): Promise<void> {
    this._stopHeartbeatTimer();
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }
    this._emitStatus({ status: "disconnected" });
  }

  override heartbeat(): void {
    super.heartbeat();
    const ping = this.wsConfig.ping_payload ?? JSON.stringify({ action: "heartbeat" });
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(ping);
    }
  }

  // ── Override this in vendor-specific subclasses ───────────
  decode(raw: RawVendorMessage): NormalizedMarketEvent | NormalizedMarketEvent[] | null {
    try {
      const msg = typeof raw === "string" ? JSON.parse(raw) : raw;
      // Generic fallback — vendor subclasses must override this
      if (msg && typeof msg === "object" && "ltp" in msg) {
        return this._mapGenericQuote(msg as Record<string, unknown>);
      }
      return null;
    } catch (err) {
      this._emitError(err as Error);
      return null;
    }
  }

  // ── Internal ──────────────────────────────────────────────

  protected _onRawMessage(raw: Buffer | string): void {
    try {
      const events = this.decode(raw);
      if (!events) return;
      const arr = Array.isArray(events) ? events : [events];
      for (const ev of arr) {
        if (ev.sequence_no) this._checkSequenceGap(ev.sequence_no);
        this._emitEvent(ev);
      }
    } catch (err) {
      this._emitError(err as Error);
    }
  }

  protected _send(payload: object | string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      const data = typeof payload === "string" ? payload : JSON.stringify(payload);
      this.ws.send(data);
    } else {
      logger.warn({ vendor_id: this.vendor_id }, "Cannot send — WS not open");
    }
  }

  protected _mapGenericQuote(msg: Record<string, unknown>): NormalizedMarketEvent {
    const now = new Date().toISOString();
    return {
      exchange: (msg["exchange"] as string ?? "NSE") as "NSE" | "BSE",
      segment: (msg["segment"] as string ?? "CM") as "CM",
      instrument_id: String(msg["instrument_id"] ?? ""),
      vendor_token: String(msg["token"] ?? ""),
      symbol: String(msg["symbol"] ?? ""),
      series: String(msg["series"] ?? "EQ"),
      event_type: "quote",
      ltp: Number(msg["ltp"] ?? 0),
      open: Number(msg["open"] ?? 0),
      high: Number(msg["high"] ?? 0),
      low: Number(msg["low"] ?? 0),
      close: Number(msg["close"] ?? 0),
      prev_close: Number(msg["prev_close"] ?? 0),
      change: Number(msg["change"] ?? 0),
      change_pct: Number(msg["change_pct"] ?? 0),
      volume: Number(msg["volume"] ?? 0),
      last_trade_time: String(msg["last_trade_time"] ?? now),
      exchange_timestamp: String(msg["exchange_timestamp"] ?? now),
      ingested_at: now,
      market_status: "open",
      feed_type: "live",
      vendor_id: this.vendor_id,
    };
  }
}
