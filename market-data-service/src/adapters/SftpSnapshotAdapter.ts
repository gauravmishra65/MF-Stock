import SftpClient from "ssh2-sftp-client";
import pino from "pino";
import { EventEmitter } from "events";
import type {
  IVendorAdapter, VendorAdapterConfig, SubscribeRequest,
  AdapterEventHandler, StatusHandler, ErrorHandler,
} from "./VendorAdapter.interface.js";
import type { NormalizedMarketEvent, FeedStatus, IngestionMetrics, RawVendorMessage } from "../types/index.js";

const logger = pino({ name: "SftpSnapshotAdapter" });

// ============================================================
// SFTP snapshot adapter — for 15-minute delayed or minute-bar
// snapshot files delivered via SFTP by NSE/vendor.
// Polls the SFTP location on a configurable interval and emits
// parsed snapshot events. Used for anonymous/public traffic
// where live data entitlement is not required.
// ============================================================

export interface SftpSnapshotConfig extends VendorAdapterConfig {
  sftp_host: string;
  sftp_user: string;
  sftp_key_path?: string;
  sftp_password?: string;
  sftp_port?: number;
  remote_path_template: string;  // e.g. "/data/nse/cm/{YYYYMMDD}/{HHMMSS}.csv"
  poll_interval_ms: number;
  delay_label: string;           // "15min" | "1min" | "5min"
  csv_parser?: (csv: string) => NormalizedMarketEvent[];
}

export class SftpSnapshotAdapter extends EventEmitter implements IVendorAdapter {
  readonly vendor_id: string;
  private config: SftpSnapshotConfig;
  private sftp = new SftpClient();
  private pollTimer?: NodeJS.Timeout;
  private _status: FeedStatus["status"] = "disconnected";
  private _lastHeartbeat = new Date().toISOString();
  private _reconnectCount = 0;
  private metrics: IngestionMetrics;

  constructor(config: SftpSnapshotConfig) {
    super();
    this.config = config;
    this.vendor_id = config.vendor_id;
    this.metrics = {
      vendor_id: config.vendor_id, messages_received: 0, parse_errors: 0,
      sequence_gaps: 0, last_sequence_no: 0, avg_lag_ms: 0, max_lag_ms: 0,
      ts: new Date().toISOString(),
    };
  }

  onData(handler: AdapterEventHandler): void { this.on("data", handler); }
  onStatus(handler: StatusHandler): void { this.on("status", handler); }
  onError(handler: ErrorHandler): void { this.on("adapterError", handler); }

  async connect(): Promise<void> {
    await this.sftp.connect({
      host: this.config.sftp_host,
      port: this.config.sftp_port ?? 22,
      username: this.config.sftp_user,
      password: this.config.sftp_password,
      privateKey: this.config.sftp_key_path
        ? (await import("fs")).readFileSync(this.config.sftp_key_path)
        : undefined,
    });
    logger.info({ vendor_id: this.vendor_id }, "SFTP connected");
  }

  async authenticate(): Promise<void> {
    // SFTP auth is part of connect(); no separate step
    this._status = "connected";
    this.emit("status", this.getStatus());
  }

  async subscribe(_instruments: SubscribeRequest[]): Promise<void> {
    // SFTP snapshots deliver all instruments in bulk files — no per-symbol subscription
    if (!this.pollTimer) {
      this.pollTimer = setInterval(() => void this._poll(), this.config.poll_interval_ms);
      void this._poll(); // immediate first poll
    }
  }

  async unsubscribe(_instruments: SubscribeRequest[]): Promise<void> {
    // No-op for SFTP — either you poll or you don't
  }

  async close(): Promise<void> {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = undefined; }
    await this.sftp.end();
    this._status = "disconnected";
    this.emit("status", this.getStatus());
  }

  decode(raw: RawVendorMessage): NormalizedMarketEvent[] {
    const csv = typeof raw === "string" ? raw : raw.toString();
    if (this.config.csv_parser) return this.config.csv_parser(csv);
    return this._defaultCsvParser(csv);
  }

  heartbeat(): void { this._lastHeartbeat = new Date().toISOString(); }
  async recover(): Promise<void> { await this._poll(); }

  getStatus(): FeedStatus {
    return {
      vendor_id: this.vendor_id, status: this._status,
      last_heartbeat: this._lastHeartbeat, reconnect_count: this._reconnectCount,
      ts: new Date().toISOString(),
    };
  }
  getMetrics(): IngestionMetrics { return { ...this.metrics, ts: new Date().toISOString() }; }

  // ── Polling ───────────────────────────────────────────────

  private async _poll(): Promise<void> {
    try {
      const path = this._buildPath();
      const buffer = await this.sftp.get(path) as Buffer;
      const csv = buffer.toString("utf-8");
      const events = this.decode(csv);
      for (const ev of events) {
        this.metrics.messages_received++;
        this.emit("data", ev);
      }
      this.heartbeat();
      logger.info({ vendor_id: this.vendor_id, path, count: events.length }, "Snapshot polled");
    } catch (err) {
      this.metrics.parse_errors++;
      logger.error({ err, vendor_id: this.vendor_id }, "SFTP poll error");
      this.emit("adapterError", err as Error);
    }
  }

  private _buildPath(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const YYYYMMDD = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const HH = pad(now.getHours());
    const MM = pad(now.getMinutes() - (now.getMinutes() % (this.config.poll_interval_ms / 60_000)));
    return this.config.remote_path_template
      .replace("{YYYYMMDD}", YYYYMMDD)
      .replace("{HH}", HH)
      .replace("{MM}", MM);
  }

  // Default CSV parser — override via csv_parser config for vendor-specific format
  private _defaultCsvParser(csv: string): NormalizedMarketEvent[] {
    const now = new Date().toISOString();
    const lines = csv.split("\n").filter(Boolean);
    const header = lines[0]?.split(",").map((h) => h.trim().toLowerCase()) ?? [];
    const events: NormalizedMarketEvent[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",");
      const row: Record<string, string> = {};
      header.forEach((h, idx) => { row[h] = cols[idx]?.trim() ?? ""; });
      try {
        const ltp = parseFloat(row["close"] ?? row["ltp"] ?? "0");
        const prevClose = parseFloat(row["prev_close"] ?? "0");
        events.push({
          exchange: (row["exchange"]?.toUpperCase() as "NSE" | "BSE") ?? "NSE",
          segment: "CM",
          instrument_id: row["instrument_id"] ?? row["symbol"] ?? "",
          vendor_token: row["token"] ?? row["symbol"] ?? "",
          symbol: row["symbol"] ?? "",
          series: row["series"] ?? "EQ",
          isin: row["isin"],
          event_type: "quote",
          ltp, open: parseFloat(row["open"] ?? "0"),
          high: parseFloat(row["high"] ?? "0"), low: parseFloat(row["low"] ?? "0"),
          close: ltp, prev_close: prevClose,
          change: ltp - prevClose,
          change_pct: prevClose > 0 ? parseFloat(((ltp - prevClose) / prevClose * 100).toFixed(2)) : 0,
          volume: parseInt(row["volume"] ?? "0"),
          last_trade_time: now, exchange_timestamp: now, ingested_at: now,
          market_status: "closed",
          feed_type: "delayed",
          vendor_id: this.vendor_id,
        });
      } catch { this.metrics.parse_errors++; }
    }
    return events;
  }
}
