import { register, Counter, Gauge, Histogram } from "prom-client";
import pino from "pino";

const logger = pino({ name: "MetricsCollector" });

// ============================================================
// Prometheus metrics for the market data service.
// Exposed at GET /metrics in text/plain format.
// Scraped by Prometheus, visualized in Grafana.
// ============================================================

export class MetricsCollector {
  // ── Ingest ────────────────────────────────────────────────
  readonly ticksReceived = new Counter({
    name: "market_ticks_received_total",
    help: "Total tick events received from all vendors",
    labelNames: ["vendor_id", "exchange", "segment"],
  });

  readonly parseErrors = new Counter({
    name: "market_parse_errors_total",
    help: "Total vendor message parse errors",
    labelNames: ["vendor_id"],
  });

  readonly sequenceGaps = new Counter({
    name: "market_sequence_gaps_total",
    help: "Total sequence number gaps detected",
    labelNames: ["vendor_id"],
  });

  readonly reconnects = new Counter({
    name: "market_vendor_reconnects_total",
    help: "Total vendor adapter reconnect attempts",
    labelNames: ["vendor_id"],
  });

  // ── Lag ───────────────────────────────────────────────────
  readonly ingestLagMs = new Histogram({
    name: "market_ingest_lag_ms",
    help: "Lag between exchange timestamp and ingestion time (ms)",
    labelNames: ["vendor_id", "exchange"],
    buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000],
  });

  readonly normalizationLatencyMs = new Histogram({
    name: "market_normalization_latency_ms",
    help: "Time to normalize a tick event (ms)",
    buckets: [0.1, 0.5, 1, 2, 5, 10],
  });

  readonly fanoutLatencyMs = new Histogram({
    name: "market_fanout_latency_ms",
    help: "Time from ingest to WebSocket fanout (ms)",
    labelNames: ["exchange"],
    buckets: [1, 5, 10, 25, 50, 100, 250, 500],
  });

  // ── Cache ─────────────────────────────────────────────────
  readonly cacheHits = new Counter({
    name: "market_cache_hits_total",
    help: "Redis quote cache hits",
    labelNames: ["exchange"],
  });

  readonly cacheMisses = new Counter({
    name: "market_cache_misses_total",
    help: "Redis quote cache misses",
    labelNames: ["exchange"],
  });

  readonly staleQuotes = new Gauge({
    name: "market_stale_quotes_count",
    help: "Number of symbols with stale quotes (past TTL)",
    labelNames: ["exchange"],
  });

  // ── Candles ───────────────────────────────────────────────
  readonly candlesBuilt = new Counter({
    name: "market_candles_built_total",
    help: "Total OHLC bars built",
    labelNames: ["exchange", "resolution"],
  });

  readonly candleDbWriteErrors = new Counter({
    name: "market_candle_db_write_errors_total",
    help: "Total OHLC bar write errors",
  });

  // ── Alerts ────────────────────────────────────────────────
  readonly alertsFired = new Counter({
    name: "market_alerts_fired_total",
    help: "Total alert triggers fired",
    labelNames: ["condition_type"],
  });

  // ── Gateway ───────────────────────────────────────────────
  readonly wsConnected = new Gauge({
    name: "market_ws_clients_connected",
    help: "Currently connected WebSocket clients",
  });

  readonly wsSubscriptions = new Gauge({
    name: "market_ws_subscriptions_total",
    help: "Total active channel subscriptions across all WS clients",
  });

  readonly wsMessagesSent = new Counter({
    name: "market_ws_messages_sent_total",
    help: "Total WebSocket messages sent to clients",
    labelNames: ["channel_type"],
  });

  // ── Feed status ───────────────────────────────────────────
  readonly feedStatus = new Gauge({
    name: "market_feed_status",
    help: "Feed status per vendor (1=connected, 0=degraded, -1=disconnected)",
    labelNames: ["vendor_id"],
  });

  // ── Kafka ─────────────────────────────────────────────────
  readonly kafkaProduceErrors = new Counter({
    name: "market_kafka_produce_errors_total",
    help: "Kafka producer errors",
    labelNames: ["topic"],
  });

  // ── Helpers ───────────────────────────────────────────────

  recordIngestLag(vendorId: string, exchange: string, exchangeTimestamp: string): void {
    const exchangeMs = new Date(exchangeTimestamp).getTime();
    const nowMs = Date.now();
    if (exchangeMs > 0 && nowMs > exchangeMs) {
      this.ingestLagMs.labels(vendorId, exchange).observe(nowMs - exchangeMs);
    }
  }

  recordFeedStatus(vendorId: string, status: "connected" | "degraded" | "disconnected"): void {
    const val = status === "connected" ? 1 : status === "degraded" ? 0 : -1;
    this.feedStatus.labels(vendorId).set(val);
  }

  // Returns Prometheus text exposition
  async getMetrics(): Promise<string> {
    return register.metrics();
  }

  contentType(): string {
    return register.contentType;
  }
}

// Singleton
export const metrics = new MetricsCollector();
