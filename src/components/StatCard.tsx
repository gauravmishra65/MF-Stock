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
    tone === "positive" ? "text-profit"
    : tone === "negative" ? "text-loss"
    : "text-text-primary";

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium uppercase tracking-wide text-text-tertiary">
          {label}
        </span>
        {icon && <span className="text-text-tertiary">{icon}</span>}
      </div>
      <div className={`text-xl sm:text-2xl font-semibold tabular ${toneColor}`}>
        {value}
      </div>
      {hint != null && (
        <div className="mt-1 text-sm text-text-secondary tabular">{hint}</div>
      )}
    </div>
  );
}
