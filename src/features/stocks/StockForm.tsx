import { useState } from "react";
import { Loader2, X } from "lucide-react";
import type { Stock, StockSector } from "../../types";
import { uid } from "../../lib/storage";

interface Props {
  initial: Stock | null;
  busy?: boolean;
  error?: string | null;
  onSave: (stock: Stock) => void | Promise<void>;
  onCancel: () => void;
}

const SECTORS: StockSector[] = [
  "Technology",
  "Financial",
  "Healthcare",
  "Consumer",
  "Energy",
  "Industrial",
  "Utilities",
  "Materials",
  "Realty",
  "Communication",
  "Other",
];

export default function StockForm({ initial, busy, error, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Stock>(
    initial ?? {
      id: uid("stk"),
      ticker: "",
      name: "",
      sector: "Technology",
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
      className="fixed inset-0 z-30 bg-ink-900/40 backdrop-blur-sm grid place-items-center p-4"
      onClick={() => !busy && onCancel()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg card p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-ink-50">
            {initial ? "Edit Stock" : "Add Stock"}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="btn-ghost !p-1.5"
            disabled={busy}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Ticker</label>
            <input
              className="input font-mono uppercase"
              value={form.ticker}
              onChange={(e) => update("ticker", e.target.value)}
              placeholder="e.g. INFY"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="label">Company Name</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="e.g. Infosys Ltd"
              required
            />
          </div>
          <div>
            <label className="label">Sector</label>
            <select
              className="input"
              value={form.sector}
              onChange={(e) => update("sector", e.target.value as StockSector)}
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Purchase Date</label>
            <input
              type="date"
              className="input"
              value={form.purchaseDate}
              onChange={(e) => update("purchaseDate", e.target.value)}
            />
          </div>
          <div>
            <label className="label">Quantity</label>
            <input
              type="number"
              step="1"
              min="0"
              className="input"
              value={form.quantity || ""}
              onChange={(e) => update("quantity", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Average Price</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.avgPrice || ""}
              onChange={(e) => update("avgPrice", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Current Price</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.currentPrice || ""}
              onChange={(e) => update("currentPrice", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Notes</label>
            <input
              className="input"
              value={form.notes ?? ""}
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Optional thesis or watch note"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200 text-sm p-3">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {initial ? "Save Changes" : "Add Stock"}
          </button>
        </div>
      </form>
    </div>
  );
}
