import type { ReactNode } from 'react';
import { Logo } from './Logo';

interface StatusPageProps {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}

/** Page d'état plein écran : introuvable, accès refusé, serveur injoignable. */
export function StatusPage({ title, children, actions }: StatusPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 px-6 py-8 dark:bg-neutral-950">
      <Logo />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-12">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-3 space-y-2 text-neutral-600 dark:text-neutral-400">{children}</div>
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
      </main>
    </div>
  );
}
