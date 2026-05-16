import pino from "pino";
import type { Pool } from "pg";
import type { NormalizedMarketEvent, AlertDefinition, AlertTrigger } from "../types/index.js";
import type { MessageBus } from "../bus/MessageBus.js";

const logger = pino({ name: "AlertEngine" });

// ============================================================
// AlertEngine
// Evaluates server-side alert conditions against every
// normalized tick. Conditions are loaded from PostgreSQL and
// cached in memory. When a condition fires, a trigger event
// is published to Kafka and the alert is optionally silenced
// for a cooldown window to prevent alert storms.
//
// Supported conditions:
//   price_above      ltp > threshold
//   price_below      ltp < threshold
//   change_pct_above change_pct > threshold (e.g. +5%)
//   change_pct_below change_pct < threshold (e.g. -5%)
//   volume_spike     volume > threshold (absolute)
//   high_52w         ltp >= 52-week high (loaded from DB)
//   low_52w          ltp <= 52-week low
// ============================================================

export class AlertEngine {
  private alerts = new Map<string, AlertDefinition>();        // alert_id → definition
  private bySymbol = new Map<string, Set<string>>();          // "NSE:RELIANCE" → Set<alert_id>
  private cooldowns = new Map<string, number>();              // alert_id → epoch ms when cooldown expires
  private high52w = new Map<string, number>();                // "NSE:RELIANCE" → 52w high
  private low52w  = new Map<string, number>();                // "NSE:RELIANCE" → 52w low

  constructor(private db: Pool, private bus: MessageBus) {}

  // ── Lifecycle ─────────────────────────────────────────────

  async load(): Promise<void> {
    const { rows } = await this.db.query<AlertRow>(
      `SELECT alert_id, user_id, instrument_id, exchange, symbol,
              condition_type, threshold, cooldown_seconds, is_active
       FROM alert_definitions WHERE is_active = true`,
    );
    this.alerts.clear();
    this.bySymbol.clear();

    for (const row of rows) {
      const def: AlertDefinition = {
        alert_id:        row.alert_id,
        user_id:         row.user_id,
        instrument_id:   row.instrument_id,
        exchange:        row.exchange as AlertDefinition["exchange"],
        symbol:          row.symbol,
        condition_type:  row.condition_type as AlertDefinition["condition_type"],
        threshold:       Number(row.threshold),
        cooldown_seconds: Number(row.cooldown_seconds ?? 300),
        is_active:       row.is_active,
      };
      this.alerts.set(def.alert_id, def);
      const symbolKey = `${def.exchange}:${def.symbol}`;
      if (!this.bySymbol.has(symbolKey)) this.bySymbol.set(symbolKey, new Set());
      this.bySymbol.get(symbolKey)!.add(def.alert_id);
    }

    await this._load52wExtremes();
    logger.info({ count: rows.length }, "Alert definitions loaded");
  }

  // Hot path — called for every normalized tick
  evaluate(event: NormalizedMarketEvent): void {
    const symbolKey = `${event.exchange}:${event.symbol}`;
    const alertIds = this.bySymbol.get(symbolKey);
    if (!alertIds || alertIds.size === 0) return;

    for (const alertId of alertIds) {
      const def = this.alerts.get(alertId);
      if (!def || !def.is_active) continue;
      if (this._isCoolingDown(alertId)) continue;

      const fired = this._evaluate(def, event);
      if (fired) {
        void this._fire(def, event, fired);
      }
    }
  }

  // CRUD for alert definitions (REST API calls this)
  async createAlert(def: Omit<AlertDefinition, "alert_id" | "is_active">): Promise<AlertDefinition> {
    const { rows } = await this.db.query<{ alert_id: string }>(
      `INSERT INTO alert_definitions
         (user_id, instrument_id, exchange, symbol, condition_type, threshold, cooldown_seconds)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING alert_id`,
      [def.user_id, def.instrument_id, def.exchange, def.symbol,
       def.condition_type, def.threshold, def.cooldown_seconds ?? 300],
    );
    const full: AlertDefinition = { ...def, alert_id: rows[0].alert_id, is_active: true };
    this.alerts.set(full.alert_id, full);
    const symbolKey = `${full.exchange}:${full.symbol}`;
    if (!this.bySymbol.has(symbolKey)) this.bySymbol.set(symbolKey, new Set());
    this.bySymbol.get(symbolKey)!.add(full.alert_id);
    return full;
  }

  async deleteAlert(alertId: string, userId: string): Promise<void> {
    await this.db.query(
      `UPDATE alert_definitions SET is_active = false WHERE alert_id = $1 AND user_id = $2`,
      [alertId, userId],
    );
    const def = this.alerts.get(alertId);
    if (def) {
      this.alerts.delete(alertId);
      this.bySymbol.get(`${def.exchange}:${def.symbol}`)?.delete(alertId);
    }
  }

  listAlerts(userId: string): AlertDefinition[] {
    return [...this.alerts.values()].filter((a) => a.user_id === userId);
  }

  // ── Evaluation logic ──────────────────────────────────────

  private _evaluate(def: AlertDefinition, ev: NormalizedMarketEvent): string | null {
    switch (def.condition_type) {
      case "price_above":
        return ev.ltp > def.threshold ? `LTP ${ev.ltp} > ${def.threshold}` : null;
      case "price_below":
        return ev.ltp < def.threshold ? `LTP ${ev.ltp} < ${def.threshold}` : null;
      case "change_pct_above":
        return ev.change_pct > def.threshold ? `Change ${ev.change_pct}% > ${def.threshold}%` : null;
      case "change_pct_below":
        return ev.change_pct < def.threshold ? `Change ${ev.change_pct}% < ${def.threshold}%` : null;
      case "volume_spike":
        return ev.volume > def.threshold ? `Volume ${ev.volume} > ${def.threshold}` : null;
      case "high_52w": {
        const h52 = this.high52w.get(`${ev.exchange}:${ev.symbol}`) ?? Infinity;
        return ev.ltp >= h52 ? `LTP ${ev.ltp} hit 52W high ${h52}` : null;
      }
      case "low_52w": {
        const l52 = this.low52w.get(`${ev.exchange}:${ev.symbol}`) ?? 0;
        return ev.ltp <= l52 && l52 > 0 ? `LTP ${ev.ltp} hit 52W low ${l52}` : null;
      }
      default:
        return null;
    }
  }

  private async _fire(def: AlertDefinition, ev: NormalizedMarketEvent, message: string): Promise<void> {
    const trigger: AlertTrigger = {
      alert_id:  def.alert_id,
      user_id:   def.user_id,
      symbol:    def.symbol,
      exchange:  def.exchange,
      condition_type: def.condition_type,
      threshold: def.threshold,
      actual_value: ev.ltp,
      message,
      triggered_at: new Date().toISOString(),
    };

    // Set cooldown before async work to prevent double-firing
    const cooldownMs = (def.cooldown_seconds ?? 300) * 1_000;
    this.cooldowns.set(def.alert_id, Date.now() + cooldownMs);

    try {
      await Promise.all([
        this.bus.publishAlert(trigger),
        this._persistTrigger(trigger),
      ]);
      logger.info({ alert_id: def.alert_id, symbol: def.symbol, message }, "Alert fired");
    } catch (err) {
      logger.error({ err, alert_id: def.alert_id }, "Alert fire error");
    }
  }

  private _isCoolingDown(alertId: string): boolean {
    const expiry = this.cooldowns.get(alertId);
    if (!expiry) return false;
    if (Date.now() > expiry) {
      this.cooldowns.delete(alertId);
      return false;
    }
    return true;
  }

  private async _persistTrigger(trigger: AlertTrigger): Promise<void> {
    await this.db.query(
      `INSERT INTO alert_triggers (alert_id, user_id, symbol, exchange, condition_type, threshold, actual_value, message, triggered_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [trigger.alert_id, trigger.user_id, trigger.symbol, trigger.exchange,
       trigger.condition_type, trigger.threshold, trigger.actual_value, trigger.message, trigger.triggered_at],
    );
  }

  private async _load52wExtremes(): Promise<void> {
    try {
      const { rows } = await this.db.query<{ exchange: string; symbol: string; high: string; low: string }>(
        `SELECT exchange, symbol,
                MAX(high) as high,
                MIN(low)  as low
         FROM ohlc_bars
         WHERE open_time >= NOW() - INTERVAL '52 weeks'
           AND resolution = '1d'
         GROUP BY exchange, symbol`,
      );
      for (const row of rows) {
        const key = `${row.exchange}:${row.symbol}`;
        this.high52w.set(key, Number(row.high));
        this.low52w.set(key, Number(row.low));
      }
      logger.info({ count: rows.length }, "52-week extremes loaded");
    } catch (err) {
      logger.warn({ err }, "Could not load 52W extremes (ohlc_bars may be empty)");
    }
  }
}

interface AlertRow {
  alert_id: string;
  user_id: string;
  instrument_id: string;
  exchange: string;
  symbol: string;
  condition_type: string;
  threshold: string | number;
  cooldown_seconds: string | number | null;
  is_active: boolean;
}
