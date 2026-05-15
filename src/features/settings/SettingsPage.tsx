import { Database, LogOut, User as UserIcon } from "lucide-react";
import type { Currency } from "../../types";
import { useAuth } from "../../lib/auth";

interface Props {
  currency: Currency;
  setCurrency: (c: Currency) => void;
}

const CURRENCIES: Array<{ code: Currency; label: string }> = [
  { code: "INR", label: "₹ Indian Rupee" },
  { code: "USD", label: "$ US Dollar" },
  { code: "EUR", label: "€ Euro" },
  { code: "GBP", label: "£ British Pound" },
];

export default function SettingsPage({ currency, setCurrency }: Props) {
  const { user, signOut } = useAuth();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold text-ink-900 dark:text-ink-50">Settings</h1>
        <p className="text-sm text-ink-500 dark:text-ink-300 mt-0.5">
          Manage your account and display preferences.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-ink-900 dark:text-ink-50 flex items-center gap-2">
          <UserIcon className="h-4 w-4" /> Account
        </h2>
        <dl className="mt-3 grid grid-cols-3 gap-y-2 text-sm">
          <dt className="text-ink-500 dark:text-ink-300">Email</dt>
          <dd className="col-span-2 text-ink-800 dark:text-ink-100">{user?.email}</dd>
          <dt className="text-ink-500 dark:text-ink-300">User ID</dt>
          <dd className="col-span-2 font-mono text-xs text-ink-600 dark:text-ink-300 break-all">
            {user?.id}
          </dd>
        </dl>
        <div className="mt-4">
          <button onClick={() => void signOut()} className="btn-danger">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-ink-900 dark:text-ink-50">Display Currency</h2>
        <p className="text-sm text-ink-500 dark:text-ink-300 mb-3">
          Used for formatting across the app. Holdings are stored as raw numbers regardless.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => setCurrency(c.code)}
              className={[
                "rounded-lg border px-3 py-2 text-sm text-left transition-colors",
                currency === c.code
                  ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200 dark:border-brand-700"
                  : "border-ink-200 text-ink-700 dark:border-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-ink-700",
              ].join(" ")}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-ink-900 dark:text-ink-50 flex items-center gap-2">
          <Database className="h-4 w-4" /> Data
        </h2>
        <p className="text-sm text-ink-500 dark:text-ink-300 mt-1">
          Your portfolio data lives in Supabase, scoped to your user ID via Row Level Security.
          Use <strong>Export CSV</strong> on each module for offline backups.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-ink-900 dark:text-ink-50">About</h2>
        <p className="text-sm text-ink-500 dark:text-ink-300">
          Portfolio Console consolidates a Mutual Fund tracker and a Stock tracker under one shell.
          Each module operates independently — the Dashboard rolls up totals across both.
        </p>
      </div>
    </div>
  );
}
