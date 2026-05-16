import pino from "pino";
import type { Pool } from "pg";
import type { Instrument, Exchange } from "../types/index.js";

const logger = pino({ name: "SymbolMasterService" });

// ============================================================
// Symbol master service — in-memory lookup for hot path with
// periodic reload from PostgreSQL. Resolves vendor tokens to
// internal instrument IDs and enriches events with ISIN, series,
// lot size, etc. Also powers universal search API.
// ============================================================

export class SymbolMasterService {
  private byExchangeSymbol = new Map<string, Instrument>();   // "{NSE}:{RELIANCE}" → Instrument
  private byInstrumentId  = new Map<string, Instrument>();   // UUID → Instrument
  private byIsin          = new Map<string, Instrument>();   // ISIN → Instrument
  private byVendorToken   = new Map<string, Map<string, Instrument>>(); // vendor_id → token → Instrument
  private _lastReloaded   = new Date().toISOString();

  constructor(private db: Pool) {}

  async load(): Promise<void> {
    logger.info("Loading symbol master from database");
    const { rows } = await this.db.query<InstrumentRow>(`
      SELECT * FROM instruments WHERE is_active = true
    `);
    this.byExchangeSymbol.clear();
    this.byInstrumentId.clear();
    this.byIsin.clear();
    this.byVendorToken.clear();

    for (const row of rows) {
      const inst = this._fromRow(row);
      this.byExchangeSymbol.set(`${inst.exchange}:${inst.symbol}`, inst);
      this.byInstrumentId.set(inst.instrument_id, inst);
      if (inst.isin) this.byIsin.set(inst.isin, inst);
      for (const [vendorId, token] of Object.entries(inst.vendor_token)) {
        if (!this.byVendorToken.has(vendorId)) {
          this.byVendorToken.set(vendorId, new Map());
        }
        this.byVendorToken.get(vendorId)!.set(token, inst);
      }
    }
    this._lastReloaded = new Date().toISOString();
    logger.info({ count: rows.length }, "Symbol master loaded");
  }

  lookup(exchange: Exchange, symbol: string, vendorToken?: string, vendorId?: string): Instrument | null {
    // 1. Try exact exchange:symbol match
    const byKey = this.byExchangeSymbol.get(`${exchange}:${symbol}`);
    if (byKey) return byKey;

    // 2. Try vendor token
    if (vendorToken && vendorId) {
      const vendorMap = this.byVendorToken.get(vendorId);
      if (vendorMap) {
        const byToken = vendorMap.get(vendorToken);
        if (byToken) return byToken;
      }
    }

    return null;
  }

  getById(id: string): Instrument | null {
    return this.byInstrumentId.get(id) ?? null;
  }

  getByIsin(isin: string): Instrument | null {
    return this.byIsin.get(isin) ?? null;
  }

  search(query: string, limit = 20): Instrument[] {
    const q = query.toLowerCase();
    const results: Instrument[] = [];
    for (const inst of this.byInstrumentId.values()) {
      if (
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q) ||
        inst.isin?.toLowerCase() === q
      ) {
        results.push(inst);
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  allSymbols(exchange?: Exchange): Instrument[] {
    const result: Instrument[] = [];
    for (const inst of this.byInstrumentId.values()) {
      if (!exchange || inst.exchange === exchange) result.push(inst);
    }
    return result;
  }

  get lastReloaded() { return this._lastReloaded; }
  get size() { return this.byInstrumentId.size; }

  private _fromRow(row: InstrumentRow): Instrument {
    return {
      instrument_id: row.instrument_id,
      exchange: row.exchange as Exchange,
      segment: row.segment as Instrument["segment"],
      symbol: row.symbol,
      name: row.name,
      series: row.series,
      isin: row.isin ?? undefined,
      lot_size: Number(row.lot_size),
      tick_size: Number(row.tick_size),
      expiry: row.expiry ?? undefined,
      strike: row.strike ? Number(row.strike) : undefined,
      option_type: row.option_type as Instrument["option_type"] ?? undefined,
      underlying: row.underlying ?? undefined,
      sector: row.sector ?? undefined,
      industry: row.industry ?? undefined,
      is_active: row.is_active,
      vendor_token: (row.vendor_token as Record<string, string>) ?? {},
    };
  }
}

interface InstrumentRow {
  instrument_id: string;
  exchange: string;
  segment: string;
  symbol: string;
  name: string;
  series: string;
  isin: string | null;
  lot_size: string;
  tick_size: string;
  expiry: string | null;
  strike: string | null;
  option_type: string | null;
  underlying: string | null;
  sector: string | null;
  industry: string | null;
  is_active: boolean;
  vendor_token: unknown;
}
