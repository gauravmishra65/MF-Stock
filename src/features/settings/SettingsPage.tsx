import { Database, Moon, Sun, User as UserIcon } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useUIStore } from "../../lib/store";
import type { Currency } from "../../types";

const CURRENCIES: Array<{ code: Currency; label: string }> = [
  { code: "INR", label: "₹ Indian Rupee" },
  { code: "USD", label: "$ US Dollar" },
  { code: "EUR", label: "€ Euro" },
  { code: "GBP", label: "£ British Pound" },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, currency, setTheme, setCurrency } = useUIStore();

  return (
    <div className="space-y-6 max-w-2xl pb-20 md:pb-0">
      <div>
        <h1 className="section-title">Settings</h1>
        <p className="section-subtitle">Manage your account and display preferences</p>
      </div>

      {/* Account */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary flex items-center gap-2 mb-4">
          <UserIcon className="h-4 w-4 text-accent-blue" />
          Account
        </h2>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-text-tertiary">Email</dt>
            <dd className="text-text-primary">{user?.email}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-tertiary">User ID</dt>
            <dd className="font-mono text-xs text-text-secondary break-all max-w-xs text-right">{user?.id}</dd>
          </div>
        </dl>
      </div>

      {/* Theme */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary mb-4">Appearance</h2>
        <div className="flex gap-3">
          <button
            onClick={() => setTheme("dark")}
            className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-button border text-sm font-medium transition-colors ${
              theme === "dark"
                ? "bg-accent-blue/10 text-accent-blue border-accent-blue/30"
                : "border-surface-border text-text-secondary hover:text-text-primary"
            }`}
          >
            <Moon className="h-4 w-4" />
            Dark (Recommended)
          </button>
          <button
            onClick={() => setTheme("light")}
            className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-button border text-sm font-medium transition-colors ${
              theme === "light"
                ? "bg-accent-blue/10 text-accent-blue border-accent-blue/30"
                : "border-surface-border text-text-secondary hover:text-text-primary"
            }`}
          >
            <Sun className="h-4 w-4" />
            Light
          </button>
        </div>
      </div>

      {/* Currency */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary mb-1">Display Currency</h2>
        <p className="text-sm text-text-tertiary mb-4">
          Used for formatting across the app. Holdings are stored as raw numbers.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => setCurrency(c.code)}
              className={`rounded-button border px-4 py-3 text-sm text-left font-medium transition-colors ${
                currency === c.code
                  ? "border-accent-blue/30 bg-accent-blue/10 text-accent-blue"
                  : "border-surface-border text-text-secondary hover:text-text-primary hover:border-text-tertiary"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data info */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary flex items-center gap-2 mb-3">
          <Database className="h-4 w-4 text-accent-blue" />
          Data Storage
        </h2>
        <p className="text-sm text-text-secondary">
          Your portfolio data is stored securely in Supabase PostgreSQL with Row Level Security —
          only you can access your data. Use <strong>Export CSV</strong> from Portfolio or Mutual Funds for offline backups.
        </p>
      </div>

      {/* About */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary mb-3">About FolioNSE</h2>
        <p className="text-sm text-text-secondary">
          FolioNSE is a professional NSE &amp; BSE portfolio tracker with live market data,
          technical analysis, AI-powered insights, and comprehensive P&amp;L reporting for Indian retail investors.
        </p>
        <div className="mt-3 pt-3 border-t border-surface-border text-xs text-text-tertiary">
          v1.0.0 · Built with React + Supabase · Market data via Yahoo Finance
        </div>
      </div>

      <p className="disclaimer text-center">
        FolioNSE is a portfolio tracking tool only. No order placement or brokerage services.
        Not affiliated with NSE, BSE, or SEBI.
      </p>
    </div>
  );
}
