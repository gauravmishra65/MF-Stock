import pino from "pino";
import type { Pool } from "pg";
import type { NormalizedMarketEvent, OHLCBar, Resolution } from "../types/index.js";
import type { MessageBus } from "../bus/MessageBus.js";
import type { RedisQuoteCache } from "../cache/RedisQuoteCache.js";

export type { Resolution };

const logger = pino({ name: "CandleBuilder" });

const RESOLUTION_MS: Record<Resolution, number> = {
  "1s":  1_000,
  "1m":  60_000,
  "3m":  180_000,
  "5m":  300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h":  3_600_000,
  "1d":  86_400_000,
};

interface OpenBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  vwap_num: number;  // sum(price * qty) for VWAP
  ticks: number;
  open_ts: string;
  bucket_start: number;
}

// ============================================================
// CandleBuilder
// Aggregates tick events into OHLCV bars for configured
// resolutions. Each (exchange, symbol, resolution) has one
// open bar in memory. When a tick falls into a new bucket,
// the previous bar is closed, persisted to TimescaleDB via
// the ohlc_bars table, and published to Kafka.
//
// Designed for the hot path: no async in the tick handler.
// Flushes to DB are async and fire-and-forget.
// ============================================================

export class CandleBuilder {
  private bars = new Map<string, OpenBar>();
  private resolutions: Resolution[];

  constructor(
    private db: Pool,
    private bus: MessageBus,
    private cache: RedisQuoteCache,
    resolutions: Resolution[] = ["1m", "5m", "15m", "1h", "1d"],
  ) {
    this.resolutions = resolutions;
  }

  // Called synchronously for every normalized quote tick
  onTick(event: NormalizedMarketEvent): void {
    if (event.ltp <= 0) return;
    const now = Date.now();
    for (const res of this.resolutions) {
      this._processTick(event, res, now);
    }
  }

  // Flush all open bars (called on market close / shutdown)
  async flushAll(): Promise<void> {
    const promises: Promise<void>[] = [];
    for (const [key, bar] of this.bars.entries()) {
      const [exchange, symbol, resolution] = key.split(":");
      const ohlc = this._buildOHLC(exchange, symbol, resolution as Resolution, bar);
      promises.push(this._persist(ohlc));
      promises.push(this.cache.setCandle(exchange, symbol, resolution, ohlc));
    }
    this.bars.clear();
    await Promise.allSettled(promises);
    logger.info("Flushed all open candle bars");
  }

  // ── TimescaleDB query interface ───────────────────────────

  async getCandles(
    exchange: string,
    symbol: string,
    resolution: Resolution,
    from: Date,
    to: Date,
    limit = 500,
  ): Promise<OHLCBar[]> {
    const { rows } = await this.db.query<OHLCBarRow>(
      `SELECT instrument_id, exchange, symbol, resolution, open_time,
              open, high, low, close, volume, vwap, ticks
       FROM ohlc_bars
       WHERE exchange = $1 AND symbol = $2 AND resolution = $3
         AND open_time >= $4 AND open_time < $5
       ORDER BY open_time ASC
       LIMIT $6`,
      [exchange, symbol, resolution, from, to, limit],
    );
    return rows.map(this._fromRow);
  }

  async getLatestCandle(exchange: string, symbol: string, resolution: Resolution): Promise<OHLCBar | null> {
    // Try cache first
    const cached = await this.cache.getCandle(exchange, symbol, resolution);
    if (cached) return cached;

    const { rows } = await this.db.query<OHLCBarRow>(
      `SELECT instrument_id, exchange, symbol, resolution, open_time,
              open, high, low, close, volume, vwap, ticks
       FROM ohlc_bars
       WHERE exchange = $1 AND symbol = $2 AND resolution = $3
       ORDER BY open_time DESC LIMIT 1`,
      [exchange, symbol, resolution],
    );
    return rows.length > 0 ? this._fromRow(rows[0]) : null;
  }

  // ── Internal ──────────────────────────────────────────────

  private _processTick(event: NormalizedMarketEvent, res: Resolution, nowMs: number): void {
    const bucketMs  = RESOLUTION_MS[res];
    const bucketStart = Math.floor(nowMs / bucketMs) * bucketMs;
    const key = `${event.exchange}:${event.symbol}:${res}`;
    const existing = this.bars.get(key);

    if (!existing || existing.bucket_start !== bucketStart) {
      // Close previous bar
      if (existing) {
        const ohlc = this._buildOHLC(event.exchange, event.symbol, res, existing);
        void this._closeBar(ohlc);
      }
      // Open new bar
      this.bars.set(key, {
        open: event.ltp,
        high: event.ltp,
        low: event.ltp,
        close: event.ltp,
        volume: event.volume,
        vwap_num: event.ltp * event.volume,
        ticks: 1,
        open_ts: new Date(bucketStart).toISOString(),
        bucket_start: bucketStart,
      });
    } else {
      // Update existing bar
      existing.high   = Math.max(existing.high, event.ltp);
      existing.low    = Math.min(existing.low, event.ltp);
      existing.close  = event.ltp;
      existing.volume += event.volume;
      existing.vwap_num += event.ltp * event.volume;
      existing.ticks++;
    }
  }

  private _buildOHLC(exchange: string, symbol: string, resolution: Resolution, bar: OpenBar): OHLCBar {
    return {
      instrument_id: `${exchange}:${symbol}`,
      exchange: exchange as "NSE" | "BSE",
      symbol,
      resolution,
      open_time: bar.open_ts,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
      vwap: bar.volume > 0 ? parseFloat((bar.vwap_num / bar.volume).toFixed(2)) : bar.close,
      ticks: bar.ticks,
    };
  }

  private async _closeBar(bar: OHLCBar): Promise<void> {
    await Promise.allSettled([
      this._persist(bar),
      this.bus.publishOHLC(bar),
      this.cache.setCandle(bar.exchange, bar.symbol, bar.resolution, bar),
    ]);
  }

  private async _persist(bar: OHLCBar): Promise<void> {
    try {
      await this.db.query(
        `INSERT INTO ohlc_bars
           (instrument_id, exchange, symbol, resolution, open_time, open, high, low, close, volume, vwap, ticks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (exchange, symbol, resolution, open_time)
         DO UPDATE SET high   = GREATEST(ohlc_bars.high, EXCLUDED.high),
                       low    = LEAST(ohlc_bars.low, EXCLUDED.low),
                       close  = EXCLUDED.close,
                       volume = ohlc_bars.volume + EXCLUDED.volume,
                       ticks  = ohlc_bars.ticks  + EXCLUDED.ticks`,
        [
          bar.instrument_id, bar.exchange, bar.symbol, bar.resolution,
          bar.open_time, bar.open, bar.high, bar.low, bar.close,
          bar.volume, bar.vwap, bar.ticks,
        ],
      );
    } catch (err) {
      logger.error({ err, bar: `${bar.exchange}:${bar.symbol}:${bar.resolution}` }, "OHLC persist error");
    }
  }

  private _fromRow(row: OHLCBarRow): OHLCBar {
    return {
      instrument_id: row.instrument_id,
      exchange: row.exchange as "NSE" | "BSE",
      symbol: row.symbol,
      resolution: row.resolution as Resolution,
      open_time: typeof row.open_time === "string" ? row.open_time : (row.open_time as Date).toISOString(),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume),
      vwap: Number(row.vwap),
      ticks: Number(row.ticks),
    };
  }
}

interface OHLCBarRow {
  instrument_id: string;
  exchange: string;
  symbol: string;
  resolution: string;
  open_time: string | Date;
  open: string | number;
  high: string | number;
  low: string | number;
  close: string | number;
  volume: string | number;
  vwap: string | number;
  ticks: string | number;
}
