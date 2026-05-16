import type { NormalizedMarketEvent } from "../types/index.js";
import type { SymbolMasterService } from "../symbols/SymbolMasterService.js";

// ============================================================
// Normalizer — enriches raw adapter output with internal IDs,
// validates mandatory fields, and stamps ingestion time.
// Runs synchronously in the hot path — keep it fast.
// ============================================================

export class Normalizer {
  constructor(private symbols: SymbolMasterService) {}

  normalize(event: NormalizedMarketEvent): NormalizedMarketEvent | null {
    if (!event.symbol || !event.exchange) return null;

    // Stamp ingestion time
    event.ingested_at = new Date().toISOString();

    // Resolve internal instrument_id from symbol master
    const inst = this.symbols.lookup(event.exchange, event.symbol, event.vendor_token, event.vendor_id);
    if (inst) {
      event.instrument_id = inst.instrument_id;
      if (!event.isin) event.isin = inst.isin;
      if (!event.series) event.series = inst.series;
    }

    // Clamp and validate numeric fields
    event.ltp         = this._safeNumber(event.ltp);
    event.open        = this._safeNumber(event.open);
    event.high        = this._safeNumber(event.high);
    event.low         = this._safeNumber(event.low);
    event.close       = this._safeNumber(event.close);
    event.prev_close  = this._safeNumber(event.prev_close);
    event.volume      = Math.max(0, Math.floor(this._safeNumber(event.volume)));

    // Recompute change/pct from authoritative values
    if (event.prev_close > 0) {
      event.change     = parseFloat((event.ltp - event.prev_close).toFixed(2));
      event.change_pct = parseFloat(((event.change / event.prev_close) * 100).toFixed(2));
    }

    // OHLC sanity: high >= ltp >= low
    if (event.ltp > 0) {
      event.high = Math.max(event.high, event.ltp);
      event.low  = event.low > 0 ? Math.min(event.low, event.ltp) : event.ltp;
    }

    return event;
  }

  private _safeNumber(v: unknown): number {
    const n = Number(v);
    return isFinite(n) ? n : 0;
  }
}
