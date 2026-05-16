import pino from "pino";
import { WebSocketVendorAdapter } from "./WebSocketVendorAdapter.js";
import type { VendorAdapterConfig, SubscribeRequest } from "./VendorAdapter.interface.js";
import type { NormalizedMarketEvent, RawVendorMessage, DepthLevel } from "../types/index.js";

const logger = pino({ name: "TrueDataAdapter" });

// ============================================================
// TrueData-style authorized vendor adapter
//
// TrueData is an NSE/BSE authorized data vendor providing
// WebSocket-based live Level 1 and Level 2 data.
// See: truedata.in for licensing and API documentation.
//
// This adapter models the TrueData WebSocket protocol.
// You MUST have a valid TrueData subscription to use this.
// Configure via environment variables — never hardcode credentials.
//
// TrueData WebSocket endpoint (example, verify with TrueData):
//   wss://push.truedata.in
// Auth: Send username + password after connection.
// ============================================================

export interface TrueDataConfig extends VendorAdapterConfig {
  ws_url: string;          // e.g. process.env.TRUEDATA_WS_URL
  username: string;        // process.env.TRUEDATA_USERNAME
  password: string;        // process.env.TRUEDATA_PASSWORD
}

// TrueData field indices in their bidask / depth array
const TD_BID_PRICE = 0, TD_BID_QTY = 1, TD_BID_ORDERS = 2;
const TD_ASK_PRICE = 0, TD_ASK_QTY = 1, TD_ASK_ORDERS = 2;

export class TrueDataAdapter extends WebSocketVendorAdapter {
  private tdConfig: TrueDataConfig;
  private authenticated = false;
  private pendingSubscriptions: SubscribeRequest[] = [];

  constructor(config: TrueDataConfig) {
    super({
      ...config,
      auth_payload_fn: undefined,    // we override authenticate()
      subscribe_payload_fn: undefined,
    });
    this.tdConfig = config;
  }

  override async authenticate(): Promise<void> {
    // TrueData auth: send credentials, wait for "connected" response
    this._send({
      method: "user.login",
      data: {
        username: this.tdConfig.username,
        password: this.tdConfig.password,
      },
    });

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("TrueData auth timeout")), 10_000);
      this.once("_auth_ok", () => { clearTimeout(timeout); resolve(); });
      this.once("_auth_fail", (msg: string) => { clearTimeout(timeout); reject(new Error(msg)); });
    });

    this.authenticated = true;
    this._emitStatus({ status: "connected", message: "Authenticated with TrueData" });

    // Subscribe any instruments that arrived before auth completed
    if (this.pendingSubscriptions.length) {
      await this.subscribe(this.pendingSubscriptions);
      this.pendingSubscriptions = [];
    }
  }

  override async subscribe(instruments: SubscribeRequest[]): Promise<void> {
    if (!this.authenticated) {
      this.pendingSubscriptions.push(...instruments);
      return;
    }
    for (const inst of instruments) {
      this._subscriptions.set(inst.instrument_id, inst);
    }
    // TrueData uses numeric tokens
    const tokens = instruments.map((i) => Number(i.vendor_token));
    this._send({ method: "touchline.addSymbols", data: tokens });
    logger.info({ vendor_id: this.vendor_id, count: instruments.length }, "Subscribed (TrueData)");
  }

  override async unsubscribe(instruments: SubscribeRequest[]): Promise<void> {
    for (const inst of instruments) this._subscriptions.delete(inst.instrument_id);
    const tokens = instruments.map((i) => Number(i.vendor_token));
    this._send({ method: "touchline.removeSymbols", data: tokens });
  }

  override heartbeat(): void {
    super.heartbeat();
    this._send({ method: "heartbeat" });
  }

  // ── TrueData payload decoder ──────────────────────────────
  override decode(raw: RawVendorMessage): NormalizedMarketEvent | NormalizedMarketEvent[] | null {
    try {
      const msg: Record<string, unknown> = typeof raw === "string"
        ? JSON.parse(raw) : raw as Record<string, unknown>;

      // Auth responses
      if (msg["method"] === "user.login") {
        if (msg["success"]) this.emit("_auth_ok");
        else this.emit("_auth_fail", String(msg["message"] ?? "Auth failed"));
        return null;
      }

      // Touchline updates (Level 1 quote)
      if (msg["method"] === "touchline") {
        return this._decodeTouchline(msg["data"] as Record<string, unknown>[]);
      }

      // Depth / bidask updates (Level 2)
      if (msg["method"] === "bidask") {
        return this._decodeBidAsk(msg["data"] as Record<string, unknown>);
      }

      return null;
    } catch (err) {
      this._emitError(err as Error);
      return null;
    }
  }

  private _decodeTouchline(rows: Record<string, unknown>[]): NormalizedMarketEvent[] {
    const now = new Date().toISOString();
    return rows.map((row): NormalizedMarketEvent => {
      const token = String(row["token"] ?? "");
      const sub = this._findSubByToken(token);
      const ltp = Number(row["ltp"] ?? 0);
      const prevClose = Number(row["prev_close"] ?? 0);
      const change = ltp - prevClose;
      const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

      return {
        exchange: (sub?.exchange ?? "NSE") as "NSE" | "BSE",
        segment: (sub?.segment ?? "CM") as "CM",
        instrument_id: sub?.instrument_id ?? token,
        vendor_token: token,
        symbol: String(row["symbol"] ?? sub?.symbol ?? ""),
        series: String(row["series"] ?? "EQ"),
        event_type: "quote",
        ltp,
        open: Number(row["open"] ?? 0),
        high: Number(row["high"] ?? 0),
        low: Number(row["low"] ?? 0),
        close: ltp,
        prev_close: prevClose,
        change,
        change_pct: parseFloat(changePct.toFixed(2)),
        vwap: Number(row["atp"] ?? 0),   // TrueData uses "atp" for VWAP
        volume: Number(row["vol"] ?? 0),
        total_buy_qty: Number(row["tbq"] ?? 0),
        total_sell_qty: Number(row["tsq"] ?? 0),
        oi: Number(row["oi"] ?? 0),
        oi_change: Number(row["oic"] ?? 0),
        upper_circuit: Number(row["ucl"] ?? 0),
        lower_circuit: Number(row["lcl"] ?? 0),
        last_trade_time: String(row["tt"] ?? now),
        exchange_timestamp: String(row["tt"] ?? now),
        ingested_at: now,
        market_status: "open",
        feed_type: "live",
        vendor_id: this.vendor_id,
        sequence_no: Number(row["seq"] ?? 0) || undefined,
      };
    });
  }

  private _decodeBidAsk(row: Record<string, unknown>): NormalizedMarketEvent {
    const now = new Date().toISOString();
    const token = String(row["token"] ?? "");
    const sub = this._findSubByToken(token);
    const rawBid = (row["bid"] as unknown[][]) ?? [];
    const rawAsk = (row["ask"] as unknown[][]) ?? [];

    const bid: DepthLevel[] = rawBid.map((b) => ({
      price: Number(b[TD_BID_PRICE]),
      qty: Number(b[TD_BID_QTY]),
      orders: Number(b[TD_BID_ORDERS]),
    }));
    const ask: DepthLevel[] = rawAsk.map((a) => ({
      price: Number(a[TD_ASK_PRICE]),
      qty: Number(a[TD_ASK_QTY]),
      orders: Number(a[TD_ASK_ORDERS]),
    }));

    return {
      exchange: (sub?.exchange ?? "NSE") as "NSE" | "BSE",
      segment: (sub?.segment ?? "CM") as "CM",
      instrument_id: sub?.instrument_id ?? token,
      vendor_token: token,
      symbol: sub?.symbol ?? "",
      series: "EQ",
      event_type: "depth",
      ltp: 0, open: 0, high: 0, low: 0, close: 0, prev_close: 0,
      change: 0, change_pct: 0, volume: 0,
      bid, ask,
      last_trade_time: now,
      exchange_timestamp: now,
      ingested_at: now,
      market_status: "open",
      feed_type: "live",
      vendor_id: this.vendor_id,
    };
  }

  private _findSubByToken(token: string) {
    for (const sub of this._subscriptions.values()) {
      if (sub.vendor_token === token) return sub;
    }
    return null;
  }
}

// ── Factory ───────────────────────────────────────────────────
export function createTrueDataAdapter(): TrueDataAdapter {
  return new TrueDataAdapter({
    vendor_id: "truedata",
    display_name: "TrueData",
    ws_url: process.env["TRUEDATA_WS_URL"] ?? "wss://push.truedata.in",
    username: process.env["TRUEDATA_USERNAME"] ?? "",
    password: process.env["TRUEDATA_PASSWORD"] ?? "",
    heartbeat_interval_ms: 15_000,
    reconnect_delay_ms: 3_000,
    max_reconnect_attempts: 20,
    staleness_sla_ms: 30_000,
  });
}
