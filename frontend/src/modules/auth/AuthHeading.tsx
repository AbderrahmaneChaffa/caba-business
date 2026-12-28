import type { ReactNode } from 'react';

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-semibold tracking-tight rtl:tracking-normal">{title}</h1>
      {children && <p className="mt-2 text-neutral-600 dark:text-neutral-400">{children}</p>}
    </div>
  );
}

export const LINK_CLASS =
  'rounded font-medium text-teal-700 underline-offset-4 hover:underline in-market:text-market-700 dark:text-teal-400 dark:in-market:text-market-400';
