import { ReactNode } from "react";

interface Props {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon, title, description, action }: Props) {
  return (
    <div className="card p-10 grid place-items-center text-center">
      <div className="h-12 w-12 rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200 grid place-items-center mb-3">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-ink-900 dark:text-ink-50">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-sm text-ink-500 dark:text-ink-300">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
