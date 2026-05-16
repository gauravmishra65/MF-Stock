import Fastify from "fastify";
import fastifyWebsocket from "@fastify/websocket";
import fastifyJwt from "@fastify/jwt";
import { Pool } from "pg";
import IORedis from "ioredis";
import pino from "pino";
import { SymbolMasterService } from "./symbols/SymbolMasterService.js";
import { Normalizer } from "./normalizer/Normalizer.js";
import { RedisQuoteCache } from "./cache/RedisQuoteCache.js";
import { MessageBus } from "./bus/MessageBus.js";
import { CandleBuilder } from "./candles/CandleBuilder.js";
import { AlertEngine } from "./alerts/AlertEngine.js";
import { EntitlementService } from "./entitlements/EntitlementService.js";
import { WebSocketGateway } from "./gateway/WebSocketGateway.js";
import { registerRoutes } from "./api/routes.js";
import { metrics } from "./monitoring/MetricsCollector.js";
import { createTrueDataAdapter } from "./adapters/TrueDataAdapter.js";
import type { NormalizedMarketEvent } from "./types/index.js";

const logger = pino({ name: "MarketDataService" });

// ── Config from environment ───────────────────────────────────

const config = {
  port:         parseInt(process.env["PORT"] ?? "3001"),
  jwtSecret:    process.env["JWT_SECRET"] ?? "change-me-in-production",
  pgUrl:        process.env["DATABASE_URL"] ?? "postgresql://postgres:postgres@localhost:5432/marketdata",
  redisUrl:     process.env["REDIS_URL"] ?? "redis://localhost:6379",
  kafkaBrokers: (process.env["KAFKA_BROKERS"] ?? "localhost:9092").split(","),
  enableVendor: process.env["ENABLE_VENDOR"] !== "false",
  symbolReloadIntervalMs: 60 * 60 * 1000, // 1 hour
};

async function main(): Promise<void> {
  logger.info("Starting market data service");

  // ── Database ──────────────────────────────────────────────
  const db = new Pool({ connectionString: config.pgUrl, max: 20 });
  await db.query("SELECT 1"); // verify connectivity
  logger.info("PostgreSQL connected");

  // ── Redis — two connections: cache/pub + sub ───────────────
  const redisPub = new IORedis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });
  const redisSub = new IORedis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });
  await Promise.all([redisPub.connect(), redisSub.connect()]);
  logger.info("Redis connected");

  // ── Kafka ─────────────────────────────────────────────────
  const bus = new MessageBus(config.kafkaBrokers);
  await bus.connect();
  await bus.ensureTopics();

  // ── Core services ─────────────────────────────────────────
  const cache        = new RedisQuoteCache(redisPub);
  const symbolSvc    = new SymbolMasterService(db);
  const normalizer   = new Normalizer(symbolSvc);
  const candleBldr   = new CandleBuilder(db, bus, cache);
  const alertEngine  = new AlertEngine(db, bus);
  const entitleSvc   = new EntitlementService(db, cache);
  const gateway      = new WebSocketGateway(cache, entitleSvc, redisSub);

  // ── Bootstrap data ────────────────────────────────────────
  await symbolSvc.load();
  await alertEngine.load();
  logger.info({ symbols: symbolSvc.size }, "Symbol master ready");

  // Periodic symbol master reload
  setInterval(() => {
    void symbolSvc.load().catch((err) => logger.error({ err }, "Symbol reload failed"));
  }, config.symbolReloadIntervalMs);

  // ── Ingestion pipeline ────────────────────────────────────
  // processEvent: normalize → cache → bus → candles → alerts → gateway fanout
  function processEvent(raw: NormalizedMarketEvent): void {
    const start = Date.now();

    const event = normalizer.normalize(raw);
    if (!event) return;

    metrics.ticksReceived.labels(event.vendor_id ?? "unknown", event.exchange, event.segment).inc();

    // Record ingest lag
    if (event.exchange_timestamp) {
      metrics.recordIngestLag(event.vendor_id ?? "unknown", event.exchange, event.exchange_timestamp);
    }

    // Persist to Redis quote cache
    if (event.event_type === "quote") {
      void cache.setQuote(event);
      void bus.publishQuote(event);
      candleBldr.onTick(event);
      alertEngine.evaluate(event);
      gateway.fanoutQuote(event);
    } else if (event.event_type === "depth") {
      void cache.setDepth(event);
      void bus.publishDepth(event);
      gateway.fanoutDepth(event);
    }

    metrics.fanoutLatencyMs.labels(event.exchange).observe(Date.now() - start);
  }

  // ── Vendor adapters ───────────────────────────────────────
  if (config.enableVendor) {
    const truedata = createTrueDataAdapter();

    truedata.onData((ev) => processEvent(ev));

    truedata.onStatus((status) => {
      metrics.recordFeedStatus(status.vendor_id, status.status);
      void cache.setFeedStatus(status.vendor_id, status);
      void bus.publishFeedStatus(status);
    });

    truedata.onError((err) => {
      logger.error({ err, vendor: "truedata" }, "Vendor adapter error");
      metrics.parseErrors.labels("truedata").inc();
    });

    try {
      await truedata.connect();
      await truedata.authenticate();
      logger.info("TrueData adapter connected");
    } catch (err) {
      logger.error({ err }, "TrueData connect failed — running without live feed");
    }
  }

  // Alert triggers → WS fanout
  await bus.subscribeAlerts("alert-gateway", async (trigger) => {
    gateway.fanoutAlert(trigger, trigger.user_id);
    metrics.alertsFired.labels(trigger.condition_type).inc();
  });

  // OHLC persisted → WS fanout
  await bus.subscribeOHLC("ohlc-gateway", async (bar) => {
    gateway.fanoutOHLC(bar);
    metrics.candlesBuilt.labels(bar.exchange, bar.resolution).inc();
  });

  // ── HTTP server ───────────────────────────────────────────
  const fastify = Fastify({ logger: pino({ name: "HTTP" }) });

  await fastify.register(fastifyWebsocket);
  await fastify.register(fastifyJwt, { secret: config.jwtSecret });

  // Add userId to request from JWT claim
  fastify.addHook("onRequest", async (req) => {
    try {
      await (req as typeof req & { jwtVerify(): Promise<void> }).jwtVerify();
      const payload = (req as typeof req & { user: { sub?: string } }).user;
      (req as typeof req & { userId?: string }).userId = payload.sub;
    } catch {
      // unauthenticated — fine for public endpoints
    }
  });

  gateway.register(fastify);
  await registerRoutes(fastify, {
    cache,
    candles: candleBldr,
    alerts: alertEngine,
    entitlements: entitleSvc,
    symbols: symbolSvc,
    gateway,
    metricsCollector: metrics,
  });

  gateway.startMoversBroadcast();

  await fastify.listen({ port: config.port, host: "0.0.0.0" });
  logger.info({ port: config.port }, "Market data service listening");

  // ── Graceful shutdown ─────────────────────────────────────
  async function shutdown(signal: string): Promise<void> {
    logger.info({ signal }, "Shutting down");
    await candleBldr.flushAll();
    await fastify.close();
    await bus.close();
    redisPub.disconnect();
    redisSub.disconnect();
    await db.end();
    logger.info("Shutdown complete");
    process.exit(0);
  }

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT",  () => void shutdown("SIGINT"));
}

main().catch((err) => {
  logger.error({ err }, "Fatal startup error");
  process.exit(1);
});
