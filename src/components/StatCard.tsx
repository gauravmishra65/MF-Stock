import { ReactNode } from "react";

interface Props {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "neutral" | "positive" | "negative";
}

export default function StatCard({ label, value, hint, icon, tone = "neutral" }: Props) {
  const toneColor =
    tone === "positive"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "negative"
      ? "text-red-600 dark:text-red-400"
      : "text-ink-900 dark:text-ink-50";

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-ink-500 dark:text-ink-300">
          {label}
        </span>
        {icon && (
          <span className="text-ink-400 dark:text-ink-400">{icon}</span>
        )}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular ${toneColor}`}>
        {value}
      </div>
      {hint != null && (
        <div className="mt-1 text-sm text-ink-500 dark:text-ink-300 tabular">
          {hint}
        </div>
      )}
    </div>
  );
}
