import { Kafka, Producer, Consumer, Admin, type ProducerRecord, logLevel } from "kafkajs";
import pino from "pino";
import type { NormalizedMarketEvent, OHLCBar, AlertTrigger, FeedStatus } from "../types/index.js";

const logger = pino({ name: "MessageBus" });

// ============================================================
// Kafka topics — match the architecture spec
// ============================================================
export const TOPICS = {
  RAW_NSE_CM:      "raw.nse.cm",
  RAW_BSE_CM:      "raw.bse.cm",
  MARKET_QUOTES:   "market.quotes",
  MARKET_DEPTH:    "market.depth",
  MARKET_OHLC:     "market.ohlc",
  ALERTS_TRIGGERS: "alerts.triggers",
  OPS_FEED_STATUS: "ops.feed_status",
} as const;

export type TopicName = typeof TOPICS[keyof typeof TOPICS];

// ── Message shapes per topic ──────────────────────────────────

export interface QuoteMessage {
  event: NormalizedMarketEvent;
  ts: string;
}

export interface OHLCMessage {
  bar: OHLCBar;
  ts: string;
}

export interface FeedStatusMessage {
  status: FeedStatus;
  ts: string;
}

// ============================================================
// MessageBus
// Wraps KafkaJS Producer + Consumer.
// One shared producer; consumers are created per handler group.
// ============================================================

export class MessageBus {
  private kafka: Kafka;
  private producer: Producer | null = null;
  private consumers: Consumer[] = [];
  private admin: Admin | null = null;

  constructor(brokers: string[], clientId = "market-data-service") {
    this.kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.WARN,
      retry: {
        initialRetryTime: 300,
        retries: 10,
      },
    });
  }

  // ── Lifecycle ─────────────────────────────────────────────

  async connect(): Promise<void> {
    this.producer = this.kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: 30_000,
    });
    await this.producer.connect();
    logger.info("Kafka producer connected");
  }

  async ensureTopics(): Promise<void> {
    this.admin = this.kafka.admin();
    await this.admin.connect();
    const existing = await this.admin.listTopics();
    const toCreate = Object.values(TOPICS)
      .filter((t) => !existing.includes(t))
      .map((topic) => ({
        topic,
        numPartitions: topic.startsWith("raw.") ? 12 : topic === TOPICS.MARKET_QUOTES ? 24 : 6,
        replicationFactor: 1,
        configEntries: [
          { name: "retention.ms", value: topic.startsWith("raw.") ? "3600000" : "86400000" },
          { name: "compression.type", value: "lz4" },
        ],
      }));
    if (toCreate.length > 0) {
      await this.admin.createTopics({ topics: toCreate, waitForLeaders: true });
      logger.info({ topics: toCreate.map((t) => t.topic) }, "Created Kafka topics");
    }
    await this.admin.disconnect();
    this.admin = null;
  }

  async close(): Promise<void> {
    await Promise.all(this.consumers.map((c) => c.disconnect()));
    if (this.producer) await this.producer.disconnect();
    logger.info("Kafka connections closed");
  }

  // ── Publish helpers ───────────────────────────────────────

  async publishQuote(event: NormalizedMarketEvent): Promise<void> {
    await this._send(TOPICS.MARKET_QUOTES, `${event.exchange}:${event.symbol}`, {
      event,
      ts: new Date().toISOString(),
    });
  }

  async publishDepth(event: NormalizedMarketEvent): Promise<void> {
    await this._send(TOPICS.MARKET_DEPTH, `${event.exchange}:${event.symbol}`, {
      event,
      ts: new Date().toISOString(),
    });
  }

  async publishOHLC(bar: OHLCBar): Promise<void> {
    await this._send(TOPICS.MARKET_OHLC, `${bar.exchange}:${bar.symbol}:${bar.resolution}`, {
      bar,
      ts: new Date().toISOString(),
    });
  }

  async publishRaw(exchange: "NSE" | "BSE", event: NormalizedMarketEvent): Promise<void> {
    const topic = exchange === "NSE" ? TOPICS.RAW_NSE_CM : TOPICS.RAW_BSE_CM;
    await this._send(topic, `${event.symbol}`, event);
  }

  async publishFeedStatus(status: FeedStatus): Promise<void> {
    await this._send(TOPICS.OPS_FEED_STATUS, status.vendor_id, {
      status,
      ts: new Date().toISOString(),
    });
  }

  async publishAlert(trigger: AlertTrigger): Promise<void> {
    await this._send(TOPICS.ALERTS_TRIGGERS, trigger.alert_id, trigger);
  }

  // ── Batch publish ─────────────────────────────────────────

  async publishQuoteBatch(events: NormalizedMarketEvent[]): Promise<void> {
    if (events.length === 0) return;
    const messages = events.map((event) => ({
      key: `${event.exchange}:${event.symbol}`,
      value: JSON.stringify({ event, ts: new Date().toISOString() }),
    }));
    await this._sendBatch(TOPICS.MARKET_QUOTES, messages);
  }

  // ── Subscribe helpers ─────────────────────────────────────

  async subscribeQuotes(
    groupId: string,
    handler: (event: NormalizedMarketEvent) => Promise<void>,
  ): Promise<void> {
    await this._subscribe(TOPICS.MARKET_QUOTES, groupId, async (raw) => {
      const msg = JSON.parse(raw) as QuoteMessage;
      await handler(msg.event);
    });
  }

  async subscribeOHLC(
    groupId: string,
    handler: (bar: OHLCBar) => Promise<void>,
  ): Promise<void> {
    await this._subscribe(TOPICS.MARKET_OHLC, groupId, async (raw) => {
      const msg = JSON.parse(raw) as OHLCMessage;
      await handler(msg.bar);
    });
  }

  async subscribeAlerts(
    groupId: string,
    handler: (trigger: AlertTrigger) => Promise<void>,
  ): Promise<void> {
    await this._subscribe(TOPICS.ALERTS_TRIGGERS, groupId, async (raw) => {
      const trigger = JSON.parse(raw) as AlertTrigger;
      await handler(trigger);
    });
  }

  async subscribeFeedStatus(
    groupId: string,
    handler: (status: FeedStatus) => Promise<void>,
  ): Promise<void> {
    await this._subscribe(TOPICS.OPS_FEED_STATUS, groupId, async (raw) => {
      const msg = JSON.parse(raw) as FeedStatusMessage;
      await handler(msg.status);
    });
  }

  // ── Internal ──────────────────────────────────────────────

  private async _send(topic: TopicName, key: string, value: object): Promise<void> {
    if (!this.producer) throw new Error("MessageBus not connected");
    try {
      await this.producer.send({
        topic,
        messages: [{ key, value: JSON.stringify(value) }],
      });
    } catch (err) {
      logger.error({ err, topic, key }, "Kafka send error");
      throw err;
    }
  }

  private async _sendBatch(topic: TopicName, messages: { key: string; value: string }[]): Promise<void> {
    if (!this.producer) throw new Error("MessageBus not connected");
    const record: ProducerRecord = { topic, messages };
    await this.producer.send(record);
  }

  private async _subscribe(
    topic: TopicName,
    groupId: string,
    handler: (raw: string) => Promise<void>,
  ): Promise<void> {
    const consumer = this.kafka.consumer({
      groupId,
      sessionTimeout: 30_000,
      heartbeatInterval: 3_000,
    });
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: false });
    await consumer.run({
      partitionsConsumedConcurrently: 4,
      eachMessage: async ({ message }) => {
        const raw = message.value?.toString();
        if (!raw) return;
        try {
          await handler(raw);
        } catch (err) {
          logger.error({ err, topic }, "Consumer handler error");
        }
      },
    });
    this.consumers.push(consumer);
    logger.info({ topic, groupId }, "Kafka consumer started");
  }
}
