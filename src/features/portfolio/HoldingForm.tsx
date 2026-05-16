import { useState } from "react";
import { X } from "lucide-react";
import type { Exchange, Holding, StockSector, TransactionType } from "../../types";
import { POPULAR_NSE_STOCKS } from "../../lib/market";

interface Props {
  busy: boolean;
  onCancel: () => void;
  onSave: (h: Omit<Holding, "id" | "userId" | "createdAt">) => void;
}

const SECTORS: StockSector[] = [
  "Technology","Financial","Healthcare","Consumer","Energy",
  "Industrial","Utilities","Materials","Realty","Communication",
  "Automobile","FMCG","Pharma","Metal","Oil & Gas","Other",
];

export default function HoldingForm({ busy, onCancel, onSave }: Props) {
  const [symbol, setSymbol] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [exchange, setExchange] = useState<Exchange>("NSE");
  const [sector, setSector] = useState<StockSector>("Technology");
  const [txType, setTxType] = useState<TransactionType>("BUY");
  const [quantity, setQuantity] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buyDate, setBuyDate] = useState(new Date().toISOString().slice(0, 10));
  const [broker, setBroker] = useState("");
  const [notes, setNotes] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const suggestions = POPULAR_NSE_STOCKS.filter((s) =>
    symbol.length > 0 &&
    (s.symbol.startsWith(symbol.toUpperCase()) || s.name.toLowerCase().includes(symbol.toLowerCase()))
  ).slice(0, 5);

  const selectSuggestion = (s: { symbol: string; name: string }) => {
    setSymbol(s.symbol);
    setCompanyName(s.name);
    setShowSuggestions(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      symbol: symbol.toUpperCase(),
      companyName: companyName || symbol.toUpperCase(),
      exchange,
      sector,
      transactionType: txType,
      quantity: Number(quantity),
      buyPrice: Number(buyPrice),
      buyDate,
      broker: broker || undefined,
      notes: notes || undefined,
    });
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="modal-panel">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-text-primary">Log Transaction</h2>
          <button onClick={onCancel} className="btn-ghost !p-1.5">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Transaction type */}
          <div className="flex gap-2">
            {(["BUY", "SELL"] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTxType(t)}
                className={`flex-1 py-2 text-sm font-medium rounded-button border transition-colors ${
                  txType === t
                    ? t === "BUY"
                      ? "bg-profit/10 text-profit border-profit/30"
                      : "bg-loss/10 text-loss border-loss/30"
                    : "border-surface-border text-text-secondary"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Symbol + Exchange */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 relative">
              <label className="label">Symbol *</label>
              <input
                className="input uppercase"
                placeholder="RELIANCE"
                value={symbol}
                onChange={(e) => { setSymbol(e.target.value); setShowSuggestions(true); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                required
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 z-10 mt-1 card shadow-elevated overflow-hidden">
                  {suggestions.map((s) => (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => selectSuggestion(s)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-surface-hover transition-colors"
                    >
                      <span className="font-mono font-medium text-text-primary">{s.symbol}</span>
                      <span className="text-text-tertiary ml-2 text-xs">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="label">Exchange *</label>
              <select
                className="select"
                value={exchange}
                onChange={(e) => setExchange(e.target.value as Exchange)}
              >
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </div>
          </div>

          {/* Company + Sector */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Company Name</label>
              <input
                className="input"
                placeholder="Auto-filled from symbol"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Sector *</label>
              <select
                className="select"
                value={sector}
                onChange={(e) => setSector(e.target.value as StockSector)}
              >
                {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Qty + Price + Date */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Quantity *</label>
              <input
                type="number"
                className="input"
                min="1"
                step="1"
                placeholder="100"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">Price (₹) *</label>
              <input
                type="number"
                className="input"
                min="0.01"
                step="0.01"
                placeholder="2500.00"
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">Date *</label>
              <input
                type="date"
                className="input"
                max={new Date().toISOString().slice(0, 10)}
                value={buyDate}
                onChange={(e) => setBuyDate(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Broker + Notes */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Broker</label>
              <input
                className="input"
                placeholder="Zerodha, HDFC Sec…"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Notes</label>
              <input
                className="input"
                placeholder="Optional"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Preview */}
          {quantity && buyPrice && (
            <div className="rounded-button border border-surface-border bg-surface-hover p-3 text-xs">
              <span className="text-text-tertiary">Total: </span>
              <span className="tabular font-medium text-text-primary">
                ₹ {(Number(quantity) * Number(buyPrice)).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onCancel} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary flex-1">
              {busy ? "Saving…" : `Log ${txType}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
