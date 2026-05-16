import { useState } from "react";
import { Loader2, X } from "lucide-react";
import type { Exchange, Stock, StockSector } from "../../types";
import { uid } from "../../lib/storage";

interface Props {
  initial: Stock | null;
  busy?: boolean;
  error?: string | null;
  onSave: (stock: Stock) => void | Promise<void>;
  onCancel: () => void;
}

const SECTORS: StockSector[] = [
  "Technology","Financial","Healthcare","Consumer","Energy",
  "Industrial","Utilities","Materials","Realty","Communication",
  "Automobile","FMCG","Pharma","Metal","Oil & Gas","Other",
];

export default function StockForm({ initial, busy, error, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Stock>(
    initial ?? {
      id: uid("stk"),
      ticker: "",
      name: "",
      sector: "Technology",
      exchange: "NSE",
      quantity: 0,
      avgPrice: 0,
      currentPrice: 0,
      purchaseDate: new Date().toISOString().slice(0, 10),
      notes: "",
    }
  );

  const update = <K extends keyof Stock>(key: K, value: Stock[K]) =>
    setForm((s) => ({ ...s, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ticker.trim() || !form.name.trim()) return;
    onSave({
      ...form,
      ticker: form.ticker.trim().toUpperCase(),
      name: form.name.trim(),
    });
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
    >
      <form onSubmit={handleSubmit} className="modal-panel">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-text-primary">
            {initial ? "Edit Stock" : "Add Stock"}
          </h3>
          <button type="button" onClick={onCancel} className="btn-ghost !p-1.5" disabled={busy}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Ticker *</label>
            <input
              className="input font-mono uppercase"
              value={form.ticker}
              onChange={(e) => update("ticker", e.target.value)}
              placeholder="e.g. RELIANCE"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="label">Exchange *</label>
            <select
              className="select"
              value={form.exchange ?? "NSE"}
              onChange={(e) => update("exchange", e.target.value as Exchange)}
            >
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Company Name *</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="e.g. Reliance Industries Ltd"
              required
            />
          </div>
          <div>
            <label className="label">Sector *</label>
            <select
              className="select"
              value={form.sector}
              onChange={(e) => update("sector", e.target.value as StockSector)}
            >
              {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Purchase Date</label>
            <input
              type="date"
              className="input"
              value={form.purchaseDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => update("purchaseDate", e.target.value)}
            />
          </div>
          <div>
            <label className="label">Quantity *</label>
            <input
              type="number" step="1" min="0"
              className="input"
              value={form.quantity || ""}
              onChange={(e) => update("quantity", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Avg Buy Price (₹) *</label>
            <input
              type="number" step="0.01" min="0"
              className="input"
              value={form.avgPrice || ""}
              onChange={(e) => update("avgPrice", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Current Price (₹)</label>
            <input
              type="number" step="0.01" min="0"
              className="input"
              value={form.currentPrice || ""}
              onChange={(e) => update("currentPrice", parseFloat(e.target.value) || 0)}
              placeholder="Will be updated live"
            />
          </div>
          <div>
            <label className="label">Notes</label>
            <input
              className="input"
              value={form.notes ?? ""}
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-button bg-loss-bg border border-loss/20 text-loss text-sm p-3">
            {error}
          </div>
        )}

        <div className="mt-5 flex gap-3">
          <button type="button" className="btn-secondary flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-primary flex-1" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {initial ? "Save Changes" : "Add Stock"}
          </button>
        </div>
      </form>
    </div>
  );
}
