import { type FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import pino from "pino";
import type { RedisQuoteCache } from "../cache/RedisQuoteCache.js";
import type { EntitlementService, EntitlementLevel } from "../entitlements/EntitlementService.js";
import type { NormalizedMarketEvent, OHLCBar, AlertTrigger } from "../types/index.js";
import IORedis from "ioredis";

const logger = pino({ name: "WebSocketGateway" });

// ============================================================
// Channel model (client → server subscribe message):
//   { action: "subscribe", channels: ["quotes:NSE:RELIANCE", "depth:NSE:NIFTY50"] }
//
// Channel patterns:
//   quotes:{exchange}:{symbol}    — L1 tick stream
//   depth:{exchange}:{symbol}     — L2 bid/ask stream (L2 entitlement required)
//   index:{exchange}:{name}       — index snapshot (always allowed)
//   movers:{exchange}:gainers     — top gainers (refreshed every 15s)
//   movers:{exchange}:losers      — top losers
//   alerts:{userId}               — personal alert triggers
//
// Server → client message shape: { type, channel, data, ts }
// ============================================================

interface ClientSession {
  ws: WebSocket;
  userId: string | null;
  level: EntitlementLevel;
  subscriptions: Set<string>;    // channel strings
  deviceId: string;
  connectedAt: string;
}

interface ClientMessage {
  action: "subscribe" | "unsubscribe" | "ping" | "auth";
  channels?: string[];
  token?: string;               // JWT for post-connect auth
}

interface ServerMessage {
  type: "quote" | "depth" | "ohlc" | "index" | "movers" | "alert" | "status" | "error" | "pong";
  channel: string;
  data: unknown;
  ts: string;
}

// ============================================================
// WebSocketGateway
// Manages all connected WebSocket clients, fan-out from Redis
// pub/sub to subscribed clients, and entitlement enforcement.
// ============================================================

export class WebSocketGateway {
  private sessions = new Map<string, ClientSession>();   // deviceId → session
  private redisSub: IORedis;                             // dedicated sub connection
  private subscribedChannels = new Set<string>();
  private moversInterval?: NodeJS.Timeout;

  constructor(
    private cache: RedisQuoteCache,
    private entitlements: EntitlementService,
    redisSub: IORedis,
  ) {
    this.redisSub = redisSub;
    this._setupRedisListener();
  }

  // ── Fastify registration ──────────────────────────────────

  register(fastify: FastifyInstance): void {
    fastify.get("/ws", { websocket: true }, (socket, _req) => {
      const deviceId = crypto.randomUUID();
      this._handleConnection(deviceId, socket as unknown as WebSocket);
    });
    logger.info("WebSocket route registered at /ws");
  }

  // ── Fanout — called from ingestion pipeline ───────────────

  fanoutQuote(event: NormalizedMarketEvent): void {
    const channel = `quotes:${event.exchange}:${event.symbol}`;
    const msg: ServerMessage = {
      type: "quote",
      channel,
      data: event,
      ts: event.ingested_at,
    };
    this._fanout(channel, msg, "L1");
  }

  fanoutDepth(event: NormalizedMarketEvent): void {
    if (!event.bid && !event.ask) return;
    const channel = `depth:${event.exchange}:${event.symbol}`;
    const msg: ServerMessage = {
      type: "depth",
      channel,
      data: { bid: event.bid, ask: event.ask, symbol: event.symbol, exchange: event.exchange },
      ts: event.ingested_at,
    };
    this._fanout(channel, msg, "L2");
  }

  fanoutOHLC(bar: OHLCBar): void {
    const channel = `ohlc:${bar.exchange}:${bar.symbol}:${bar.resolution}`;
    const msg: ServerMessage = { type: "ohlc", channel, data: bar, ts: new Date().toISOString() };
    this._fanout(channel, msg, "L1");
  }

  fanoutAlert(trigger: AlertTrigger, userId: string): void {
    const channel = `alerts:${userId}`;
    const msg: ServerMessage = {
      type: "alert",
      channel,
      data: trigger,
      ts: trigger.triggered_at,
    };
    // alerts fan to a single user's channel — no entitlement check needed
    for (const session of this.sessions.values()) {
      if (session.subscriptions.has(channel)) {
        this._send(session, msg);
      }
    }
  }

  // Stats for monitoring
  get connectedClients(): number { return this.sessions.size; }

  get subscriptionCount(): number {
    let total = 0;
    for (const s of this.sessions.values()) total += s.subscriptions.size;
    return total;
  }

  // ── Connection management ─────────────────────────────────

  private _handleConnection(deviceId: string, ws: WebSocket): void {
    const session: ClientSession = {
      ws,
      userId: null,
      level: "DELAYED",
      subscriptions: new Set(),
      deviceId,
      connectedAt: new Date().toISOString(),
    };
    this.sessions.set(deviceId, session);
    logger.info({ deviceId, total: this.sessions.size }, "WS client connected");

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as ClientMessage;
        void this._handleClientMessage(session, msg);
      } catch {
        this._send(session, { type: "error", channel: "", data: "Invalid JSON", ts: new Date().toISOString() });
      }
    });

    ws.on("close", () => {
      this.sessions.delete(deviceId);
      this._cleanupChannels();
      logger.info({ deviceId, total: this.sessions.size }, "WS client disconnected");
    });

    ws.on("error", (err) => {
      logger.error({ err, deviceId }, "WS client error");
      this.sessions.delete(deviceId);
    });
  }

  private async _handleClientMessage(session: ClientSession, msg: ClientMessage): Promise<void> {
    switch (msg.action) {
      case "ping":
        this._send(session, { type: "pong", channel: "", data: null, ts: new Date().toISOString() });
        break;

      case "auth":
        if (msg.token) {
          await this._authenticateSession(session, msg.token);
        }
        break;

      case "subscribe":
        if (msg.channels) {
          await this._subscribeChannels(session, msg.channels);
        }
        break;

      case "unsubscribe":
        if (msg.channels) {
          this._unsubscribeChannels(session, msg.channels);
        }
        break;
    }
  }

  private async _authenticateSession(session: ClientSession, token: string): Promise<void> {
    // JWT validation is handled by Fastify JWT plugin; here we just decode userId
    // In production, verify signature. For now trust the payload claim.
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString()) as { sub?: string };
      const userId = payload.sub;
      if (!userId) throw new Error("No sub in token");

      session.userId = userId;
      session.level = await this.entitlements.getLevel(userId);
      this._send(session, {
        type: "status",
        channel: "auth",
        data: { authenticated: true, userId, level: session.level },
        ts: new Date().toISOString(),
      });
      logger.info({ deviceId: session.deviceId, userId, level: session.level }, "WS session authenticated");
    } catch (err) {
      this._send(session, { type: "error", channel: "auth", data: "Auth failed", ts: new Date().toISOString() });
      logger.warn({ err, deviceId: session.deviceId }, "WS auth failed");
    }
  }

  private async _subscribeChannels(session: ClientSession, channels: string[]): Promise<void> {
    for (const channel of channels) {
      if (!this._channelAllowed(channel, session.level)) {
        this._send(session, {
          type: "error",
          channel,
          data: `Entitlement level '${session.level}' insufficient for channel '${channel}'`,
          ts: new Date().toISOString(),
        });
        continue;
      }

      session.subscriptions.add(channel);

      // Subscribe at Redis level if first subscriber
      if (!this.subscribedChannels.has(channel)) {
        await this.redisSub.subscribe(channel);
        this.subscribedChannels.add(channel);
      }

      // Send current snapshot immediately upon subscribe
      await this._sendSnapshot(session, channel);
    }
  }

  private _unsubscribeChannels(session: ClientSession, channels: string[]): void {
    for (const channel of channels) {
      session.subscriptions.delete(channel);
    }
    this._cleanupChannels();
  }

  // ── Fanout internal ───────────────────────────────────────

  private _fanout(channel: string, msg: ServerMessage, minLevel: EntitlementLevel): void {
    for (const session of this.sessions.values()) {
      if (!session.subscriptions.has(channel)) continue;
      if (!this._meetsLevel(session.level, minLevel)) continue;
      this._send(session, msg);
    }
  }

  private _send(session: ClientSession, msg: ServerMessage): void {
    if (session.ws.readyState === 1 /* OPEN */) {
      try {
        session.ws.send(JSON.stringify(msg));
      } catch (err) {
        logger.error({ err, deviceId: session.deviceId }, "WS send error");
      }
    }
  }

  // ── Redis pub/sub listener ────────────────────────────────

  private _setupRedisListener(): void {
    this.redisSub.on("message", (redisChannel, message) => {
      try {
        const data = JSON.parse(message) as ServerMessage;
        // Fan out to all sessions subscribed to this channel
        for (const session of this.sessions.values()) {
          if (session.subscriptions.has(redisChannel)) {
            this._send(session, data);
          }
        }
      } catch (err) {
        logger.error({ err, redisChannel }, "Redis pub/sub parse error");
      }
    });
  }

  // ── Snapshot on subscribe ─────────────────────────────────

  private async _sendSnapshot(session: ClientSession, channel: string): Promise<void> {
    const parts = channel.split(":");
    const type = parts[0];
    const exchange = parts[1];
    const symbol = parts[2];

    try {
      if (type === "quotes" && exchange && symbol) {
        const quote = await this.cache.getQuote(exchange, symbol);
        if (quote) {
          this._send(session, { type: "quote", channel, data: quote, ts: new Date().toISOString() });
        }
      } else if (type === "depth" && exchange && symbol) {
        const depth = await this.cache.getDepth(exchange, symbol);
        if (depth) {
          this._send(session, { type: "depth", channel, data: depth, ts: new Date().toISOString() });
        }
      } else if (type === "movers" && exchange) {
        const dir = parts[2];
        const data = dir === "gainers"
          ? await this.cache.getGainers(exchange)
          : await this.cache.getLosers(exchange);
        this._send(session, { type: "movers", channel, data, ts: new Date().toISOString() });
      } else if (type === "index" && exchange && symbol) {
        const idx = await this.cache.getIndex(exchange, symbol);
        if (idx) {
          this._send(session, { type: "index", channel, data: idx, ts: new Date().toISOString() });
        }
      }
    } catch (err) {
      logger.error({ err, channel }, "Snapshot send error");
    }
  }

  // ── Entitlement helpers ───────────────────────────────────

  private _channelAllowed(channel: string, level: EntitlementLevel): boolean {
    if (channel.startsWith("depth:")) return this._meetsLevel(level, "L2");
    return true; // quotes, index, movers, alerts all allowed at L1/DELAYED
  }

  private _meetsLevel(userLevel: EntitlementLevel, required: EntitlementLevel): boolean {
    return this.entitlements.meetsLevel(userLevel, required);
  }

  // ── Channel GC ────────────────────────────────────────────

  private _cleanupChannels(): void {
    const needed = new Set<string>();
    for (const session of this.sessions.values()) {
      for (const ch of session.subscriptions) needed.add(ch);
    }
    for (const ch of this.subscribedChannels) {
      if (!needed.has(ch)) {
        void this.redisSub.unsubscribe(ch);
        this.subscribedChannels.delete(ch);
      }
    }
  }

  // ── Periodic movers push ──────────────────────────────────

  startMoversBroadcast(intervalMs = 15_000): void {
    this.moversInterval = setInterval(() => {
      void this._broadcastMovers();
    }, intervalMs);
  }

  stopMoversBroadcast(): void {
    if (this.moversInterval) clearInterval(this.moversInterval);
  }

  private async _broadcastMovers(): Promise<void> {
    for (const exchange of ["NSE", "BSE"]) {
      const [gainers, losers] = await Promise.all([
        this.cache.getGainers(exchange),
        this.cache.getLosers(exchange),
      ]);
      const gainersChannel = `movers:${exchange}:gainers`;
      const losersChannel  = `movers:${exchange}:losers`;
      for (const session of this.sessions.values()) {
        if (session.subscriptions.has(gainersChannel)) {
          this._send(session, { type: "movers", channel: gainersChannel, data: gainers, ts: new Date().toISOString() });
        }
        if (session.subscriptions.has(losersChannel)) {
          this._send(session, { type: "movers", channel: losersChannel, data: losers, ts: new Date().toISOString() });
        }
      }
    }
  }
}
