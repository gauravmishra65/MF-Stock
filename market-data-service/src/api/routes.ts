import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import type { RedisQuoteCache } from "../cache/RedisQuoteCache.js";
import type { CandleBuilder } from "../candles/CandleBuilder.js";
import type { AlertEngine } from "../alerts/AlertEngine.js";
import type { EntitlementService, EntitlementLevel } from "../entitlements/EntitlementService.js";
import type { SymbolMasterService } from "../symbols/SymbolMasterService.js";
import type { WebSocketGateway } from "../gateway/WebSocketGateway.js";
import type { MetricsCollector } from "../monitoring/MetricsCollector.js";
import type { Resolution } from "../candles/CandleBuilder.js";
import type { AlertDefinition } from "../types/index.js";

// ============================================================
// REST API routes
//
// GET  /health                      — liveness / readiness
// GET  /metrics                     — Prometheus text
// GET  /quotes/:exchange/:symbol    — latest quote snapshot
// GET  /depth/:exchange/:symbol     — latest bid/ask snapshot
// GET  /chart/:exchange/:symbol     — OHLCV history
// GET  /market-movers               — top gainers/losers
// GET  /indices                     — index snapshots
// GET  /symbols/search              — symbol search
// GET  /symbols                     — list all symbols
// GET  /feed-status                 — vendor feed health
//
// POST /alerts                      — create alert (auth required)
// GET  /alerts                      — list my alerts
// DELETE /alerts/:id                — remove alert
//
// POST /admin/entitlements/:userId  — grant entitlement (admin only)
// DELETE /admin/entitlements/:userId — revoke
// GET  /admin/entitlements          — list all
// GET  /admin/entitlements/:userId/audit — audit log
// ============================================================

interface RouteServices {
  cache: RedisQuoteCache;
  candles: CandleBuilder;
  alerts: AlertEngine;
  entitlements: EntitlementService;
  symbols: SymbolMasterService;
  gateway: WebSocketGateway;
  metricsCollector: MetricsCollector;
}

export async function registerRoutes(fastify: FastifyInstance, svc: RouteServices): Promise<void> {
  const { cache, candles, alerts, entitlements, symbols, gateway, metricsCollector } = svc;

  // ── Health ────────────────────────────────────────────────
  fastify.get("/health", async (_req, reply) => {
    const redisOk = await cache.ping();
    return reply.code(redisOk ? 200 : 503).send({
      status: redisOk ? "ok" : "degraded",
      ts: new Date().toISOString(),
      clients: gateway.connectedClients,
    });
  });

  fastify.get("/metrics", async (_req, reply) => {
    reply.header("Content-Type", metricsCollector.contentType());
    return reply.send(await metricsCollector.getMetrics());
  });

  // ── Quotes ────────────────────────────────────────────────
  fastify.get<{ Params: { exchange: string; symbol: string } }>(
    "/quotes/:exchange/:symbol",
    async (req, reply) => {
      const { exchange, symbol } = req.params;
      const userId = (req as FastifyRequest & { userId?: string }).userId;
      const level = userId ? await entitlements.getLevel(userId) : "DELAYED";

      const quote = await cache.getQuote(exchange.toUpperCase(), symbol.toUpperCase());
      if (!quote) return reply.code(404).send({ error: "Quote not found" });

      const stale = await cache.isStale(exchange.toUpperCase(), symbol.toUpperCase());
      return { ...quote, stale, entitlement_level: level };
    },
  );

  fastify.get<{ Querystring: { exchange: string; symbols: string } }>(
    "/quotes",
    async (req, reply) => {
      const exchange = req.query.exchange?.toUpperCase() ?? "NSE";
      const syms = (req.query.symbols ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
      if (syms.length === 0) return reply.code(400).send({ error: "symbols required" });
      if (syms.length > 50) return reply.code(400).send({ error: "max 50 symbols per request" });
      const quotes = await cache.mgetQuotes(exchange, syms);
      return { exchange, quotes };
    },
  );

  // ── Depth ─────────────────────────────────────────────────
  fastify.get<{ Params: { exchange: string; symbol: string } }>(
    "/depth/:exchange/:symbol",
    async (req, reply) => {
      const userId = (req as FastifyRequest & { userId?: string }).userId;
      if (!userId) return reply.code(401).send({ error: "Authentication required for depth data" });

      const canDepth = await entitlements.canReceiveDepth(userId);
      if (!canDepth) return reply.code(403).send({ error: "L2 entitlement required for depth data" });

      const { exchange, symbol } = req.params;
      const depth = await cache.getDepth(exchange.toUpperCase(), symbol.toUpperCase());
      if (!depth) return reply.code(404).send({ error: "Depth data not available" });
      return depth;
    },
  );

  // ── Chart / OHLCV ─────────────────────────────────────────
  fastify.get<{
    Params: { exchange: string; symbol: string };
    Querystring: { resolution?: string; from?: string; to?: string; limit?: string };
  }>(
    "/chart/:exchange/:symbol",
    async (req, reply) => {
      const { exchange, symbol } = req.params;
      const res = (req.query.resolution ?? "1d") as Resolution;
      const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 90 * 86400_000);
      const to   = req.query.to   ? new Date(req.query.to)   : new Date();
      const limit = Math.min(parseInt(req.query.limit ?? "500"), 2000);

      const bars = await candles.getCandles(exchange.toUpperCase(), symbol.toUpperCase(), res, from, to, limit);
      return { exchange, symbol, resolution: res, bars };
    },
  );

  // ── Market movers ─────────────────────────────────────────
  fastify.get<{ Querystring: { exchange?: string; limit?: string } }>(
    "/market-movers",
    async (req) => {
      const exchange = req.query.exchange?.toUpperCase() ?? "NSE";
      const limit = Math.min(parseInt(req.query.limit ?? "10"), 50);
      const [gainers, losers] = await Promise.all([
        cache.getGainers(exchange, limit),
        cache.getLosers(exchange, limit),
      ]);
      return { exchange, gainers, losers, ts: new Date().toISOString() };
    },
  );

  // ── Indices ───────────────────────────────────────────────
  fastify.get<{ Querystring: { exchange?: string } }>(
    "/indices",
    async (req) => {
      const exchange = req.query.exchange?.toUpperCase() ?? "NSE";
      const indexNames = exchange === "NSE"
        ? ["NIFTY50", "NIFTYBANK", "NIFTYMIDCAP100", "NIFTYIT"]
        : ["SENSEX", "BANKEX", "BSE500"];
      const results = await Promise.all(
        indexNames.map(async (name) => {
          const data = await cache.getIndex(exchange, name);
          return { name, data };
        }),
      );
      return { exchange, indices: results.filter((r) => r.data !== null) };
    },
  );

  // ── Symbol search ─────────────────────────────────────────
  fastify.get<{ Querystring: { q: string; exchange?: string; limit?: string } }>(
    "/symbols/search",
    async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q || q.length < 2) return reply.code(400).send({ error: "q must be at least 2 characters" });
      const limit = Math.min(parseInt(req.query.limit ?? "20"), 100);
      const results = symbols.search(q, limit);
      return { results };
    },
  );

  fastify.get<{ Querystring: { exchange?: string } }>(
    "/symbols",
    async (req) => {
      const exchange = req.query.exchange?.toUpperCase() as "NSE" | "BSE" | undefined;
      return { symbols: symbols.allSymbols(exchange), total: symbols.size };
    },
  );

  // ── Feed status ───────────────────────────────────────────
  fastify.get("/feed-status", async () => {
    const statuses = await cache.getAllFeedStatuses();
    return { feeds: statuses, ts: new Date().toISOString() };
  });

  // ── Alerts (auth required) ────────────────────────────────
  fastify.post<{ Body: Omit<AlertDefinition, "alert_id" | "is_active" | "user_id"> }>(
    "/alerts",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const userId = (req as FastifyRequest & { userId: string }).userId;
      const def = await alerts.createAlert({ ...req.body, user_id: userId });
      return reply.code(201).send(def);
    },
  );

  fastify.get(
    "/alerts",
    { preHandler: [requireAuth] },
    async (req) => {
      const userId = (req as FastifyRequest & { userId: string }).userId;
      return { alerts: alerts.listAlerts(userId) };
    },
  );

  fastify.delete<{ Params: { id: string } }>(
    "/alerts/:id",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const userId = (req as FastifyRequest & { userId: string }).userId;
      await alerts.deleteAlert(req.params.id, userId);
      return reply.code(204).send();
    },
  );

  // ── Admin — entitlements ──────────────────────────────────
  fastify.post<{
    Params: { userId: string };
    Body: { level: EntitlementLevel; expires_at?: string; notes?: string };
  }>(
    "/admin/entitlements/:userId",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const adminId = (req as FastifyRequest & { userId: string }).userId;
      await entitlements.grant(
        req.params.userId,
        req.body.level,
        adminId,
        req.body.expires_at ? new Date(req.body.expires_at) : undefined,
        req.body.notes,
      );
      return reply.code(204).send();
    },
  );

  fastify.delete<{ Params: { userId: string }; Body: { reason?: string } }>(
    "/admin/entitlements/:userId",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const adminId = (req as FastifyRequest & { userId: string }).userId;
      await entitlements.revoke(req.params.userId, adminId, req.body?.reason);
      return reply.code(204).send();
    },
  );

  fastify.get<{ Querystring: { limit?: string; offset?: string } }>(
    "/admin/entitlements",
    { preHandler: [requireAdmin] },
    async (req) => {
      const limit  = Math.min(parseInt(req.query.limit  ?? "100"), 500);
      const offset = parseInt(req.query.offset ?? "0");
      return { entitlements: await entitlements.listAll(limit, offset) };
    },
  );

  fastify.get<{ Params: { userId: string } }>(
    "/admin/entitlements/:userId/audit",
    { preHandler: [requireAdmin] },
    async (req) => {
      return { audit: await entitlements.getAuditLog(req.params.userId) };
    },
  );
}

// ── Auth middleware ───────────────────────────────────────────

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await (req as FastifyRequest & { jwtVerify(): Promise<void> }).jwtVerify();
  } catch {
    await reply.code(401).send({ error: "Unauthorized" });
  }
}

async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await (req as FastifyRequest & { jwtVerify(): Promise<void> }).jwtVerify();
    const payload = (req as FastifyRequest & { user: { role?: string } }).user;
    if (payload.role !== "admin") {
      await reply.code(403).send({ error: "Admin access required" });
    }
  } catch {
    await reply.code(401).send({ error: "Unauthorized" });
  }
}
