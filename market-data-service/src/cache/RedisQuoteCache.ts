import type Redis from "ioredis";
import pino from "pino";
import type { NormalizedMarketEvent, OHLCBar } from "../types/index.js";

const logger = pino({ name: "RedisQuoteCache" });

// TTLs in seconds
const QUOTE_TTL   = 60;       // live quotes expire in 60s (stale detection)
const DEPTH_TTL   = 30;       // depth data is more volatile
const MOVER_TTL   = 15;       // top movers recomputed every 15s
const STATUS_TTL  = 120;

// ============================================================
// RedisQuoteCache
// Wraps Redis with typed get/set for:
//   - Latest quote per symbol         quote:{exchange}:{symbol}
//   - Depth / bidask per symbol       depth:{exchange}:{symbol}
//   - Market-wide movers lists        movers:{exchange}:{direction}
//   - Index snapshots                 index:{exchange}:{index}
//   - Feed status                     feed:status:{vendor_id}
// Also tracks staleness via EXPIRETIME so the gateway can
// push a "stale" flag to clients when a quote hasn't refreshed.
// ============================================================

export class RedisQuoteCache {
  constructor(private redis: Redis) {}

  // ── Quote ─────────────────────────────────────────────────

  async setQuote(event: NormalizedMarketEvent): Promise<void> {
    const key = `quote:${event.exchange}:${event.symbol}`;
    const pipe = this.redis.pipeline();
    pipe.set(key, JSON.stringify(event), "EX", QUOTE_TTL);
    // Sorted set for movers — score = change_pct
    const moversKey = `movers:${event.exchange}`;
    pipe.zadd(moversKey, event.change_pct, event.symbol);
    pipe.expire(moversKey, MOVER_TTL);
    await pipe.exec();
  }

  async getQuote(exchange: string, symbol: string): Promise<NormalizedMarketEvent | null> {
    const raw = await this.redis.get(`quote:${exchange}:${symbol}`);
    return raw ? (JSON.parse(raw) as NormalizedMarketEvent) : null;
  }

  async mgetQuotes(exchange: string, symbols: string[]): Promise<(NormalizedMarketEvent | null)[]> {
    if (symbols.length === 0) return [];
    const keys = symbols.map((s) => `quote:${exchange}:${s}`);
    const raws = await this.redis.mget(...keys);
    return raws.map((r) => (r ? (JSON.parse(r) as NormalizedMarketEvent) : null));
  }

  async isStale(exchange: string, symbol: string): Promise<boolean> {
    const ttl = await this.redis.ttl(`quote:${exchange}:${symbol}`);
    return ttl < 0; // -2 = key gone, -1 = no expiry (shouldn't happen)
  }

  // ── Depth ─────────────────────────────────────────────────

  async setDepth(event: NormalizedMarketEvent): Promise<void> {
    if (!event.bid && !event.ask) return;
    const key = `depth:${event.exchange}:${event.symbol}`;
    await this.redis.set(
      key,
      JSON.stringify({ bid: event.bid, ask: event.ask, ts: event.exchange_timestamp }),
      "EX",
      DEPTH_TTL,
    );
  }

  async getDepth(exchange: string, symbol: string): Promise<{ bid: unknown[]; ask: unknown[]; ts: string } | null> {
    const raw = await this.redis.get(`depth:${exchange}:${symbol}`);
    return raw ? JSON.parse(raw) : null;
  }

  // ── Movers ────────────────────────────────────────────────

  async getGainers(exchange: string, limit = 10): Promise<{ symbol: string; change_pct: number }[]> {
    const results = await this.redis.zrevrange(`movers:${exchange}`, 0, limit - 1, "WITHSCORES");
    return this._parseZrangeWithScores(results);
  }

  async getLosers(exchange: string, limit = 10): Promise<{ symbol: string; change_pct: number }[]> {
    const results = await this.redis.zrange(`movers:${exchange}`, 0, limit - 1, "WITHSCORES");
    return this._parseZrangeWithScores(results);
  }

  // ── Index snapshots ───────────────────────────────────────

  async setIndex(exchange: string, indexName: string, data: object): Promise<void> {
    await this.redis.set(`index:${exchange}:${indexName}`, JSON.stringify(data), "EX", QUOTE_TTL);
  }

  async getIndex(exchange: string, indexName: string): Promise<object | null> {
    const raw = await this.redis.get(`index:${exchange}:${indexName}`);
    return raw ? JSON.parse(raw) : null;
  }

  // ── Feed status ───────────────────────────────────────────

  async setFeedStatus(vendorId: string, status: object): Promise<void> {
    await this.redis.set(`feed:status:${vendorId}`, JSON.stringify(status), "EX", STATUS_TTL);
  }

  async getFeedStatus(vendorId: string): Promise<object | null> {
    const raw = await this.redis.get(`feed:status:${vendorId}`);
    return raw ? JSON.parse(raw) : null;
  }

  async getAllFeedStatuses(): Promise<Record<string, object>> {
    const keys = await this.redis.keys("feed:status:*");
    if (keys.length === 0) return {};
    const vals = await this.redis.mget(...keys);
    const result: Record<string, object> = {};
    for (let i = 0; i < keys.length; i++) {
      const v = vals[i];
      if (v) {
        const vendorId = keys[i].replace("feed:status:", "");
        result[vendorId] = JSON.parse(v);
      }
    }
    return result;
  }

  // ── Candle cache (latest bar per resolution) ──────────────

  async setCandle(exchange: string, symbol: string, resolution: string, bar: OHLCBar): Promise<void> {
    await this.redis.set(`candle:${exchange}:${symbol}:${resolution}`, JSON.stringify(bar), "EX", 300);
  }

  async getCandle(exchange: string, symbol: string, resolution: string): Promise<OHLCBar | null> {
    const raw = await this.redis.get(`candle:${exchange}:${symbol}:${resolution}`);
    return raw ? (JSON.parse(raw) as OHLCBar) : null;
  }

  // ── Entitlement cache (fast-path read) ───────────────────

  async setEntitlement(userId: string, level: string): Promise<void> {
    await this.redis.set(`entitlement:${userId}`, level, "EX", 300);
  }

  async getEntitlement(userId: string): Promise<string | null> {
    return this.redis.get(`entitlement:${userId}`);
  }

  async invalidateEntitlement(userId: string): Promise<void> {
    await this.redis.del(`entitlement:${userId}`);
  }

  // ── Pub/Sub for fanout ────────────────────────────────────

  async publish(channel: string, message: string): Promise<void> {
    await this.redis.publish(channel, message);
  }

  // ── Helpers ───────────────────────────────────────────────

  private _parseZrangeWithScores(results: string[]): { symbol: string; change_pct: number }[] {
    const out: { symbol: string; change_pct: number }[] = [];
    for (let i = 0; i < results.length; i += 2) {
      out.push({ symbol: results[i], change_pct: parseFloat(results[i + 1]) });
    }
    return out;
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.redis.ping();
      return res === "PONG";
    } catch {
      return false;
    }
  }

  // Flush all quote data — used in tests / restart
  async flushQuotes(exchange: string): Promise<void> {
    const keys = await this.redis.keys(`quote:${exchange}:*`);
    if (keys.length > 0) {
      await this.redis.del(...keys);
      logger.warn({ exchange, count: keys.length }, "Flushed quote cache");
    }
  }
}
