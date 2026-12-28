import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Un chiffre, ce qu'il compte, et la liste d'où il vient. À placer dans un <dl>. */
export function Tile({
  label,
  to,
  note,
  children,
}: {
  label: string;
  to: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <div className="card p-5">
      <dt className="text-sm text-neutral-600 dark:text-neutral-400">
        <Link to={to} className="rounded hover:underline">
          {label}
        </Link>
      </dt>
      <dd className="mt-2">
        <span className="block text-2xl font-semibold tracking-tight">{children}</span>
        <span className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400">{note}</span>
      </dd>
    </div>
  );
}
