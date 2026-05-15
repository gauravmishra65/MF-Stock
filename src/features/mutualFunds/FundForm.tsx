import { useState } from "react";
import { Loader2, X } from "lucide-react";
import type { FundCategory, MutualFund } from "../../types";
import { uid } from "../../lib/storage";

interface Props {
  initial: MutualFund | null;
  busy?: boolean;
  error?: string | null;
  onSave: (fund: MutualFund) => void | Promise<void>;
  onCancel: () => void;
}

const CATEGORIES: FundCategory[] = [
  "Equity",
  "Debt",
  "Hybrid",
  "Index",
  "ELSS",
  "International",
];

export default function FundForm({ initial, busy, error, onSave, onCancel }: Props) {
  const [form, setForm] = useState<MutualFund>(
    initial ?? {
      id: uid("mf"),
      name: "",
      category: "Equity",
      units: 0,
      avgNav: 0,
      currentNav: 0,
      purchaseDate: new Date().toISOString().slice(0, 10),
      sipMonthly: undefined,
      notes: "",
    }
  );

  const update = <K extends keyof MutualFund>(key: K, value: MutualFund[K]) =>
    setForm((s) => ({ ...s, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim() });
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
            {initial ? "Edit Fund" : "Add Fund"}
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
          <div className="sm:col-span-2">
            <label className="label">Fund Name</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="e.g. Parag Parikh Flexi Cap Fund"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="label">Category</label>
            <select
              className="input"
              value={form.category}
              onChange={(e) => update("category", e.target.value as FundCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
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
            <label className="label">Units</label>
            <input
              type="number"
              step="0.001"
              min="0"
              className="input"
              value={form.units || ""}
              onChange={(e) => update("units", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Average NAV</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.avgNav || ""}
              onChange={(e) => update("avgNav", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Current NAV</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.currentNav || ""}
              onChange={(e) => update("currentNav", parseFloat(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="label">Monthly SIP (optional)</label>
            <input
              type="number"
              step="100"
              min="0"
              className="input"
              value={form.sipMonthly ?? ""}
              onChange={(e) =>
                update(
                  "sipMonthly",
                  e.target.value ? parseFloat(e.target.value) : undefined
                )
              }
              placeholder="0"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Notes</label>
            <input
              className="input"
              value={form.notes ?? ""}
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Any tag or strategy note"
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
            {initial ? "Save Changes" : "Add Fund"}
          </button>
        </div>
      </form>
    </div>
  );
}
