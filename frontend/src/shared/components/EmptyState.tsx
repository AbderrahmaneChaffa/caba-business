import type { ReactNode } from 'react';

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && (
        <p className="max-w-md text-sm text-neutral-600 dark:text-neutral-400">{children}</p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
