import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';

export interface Detail {
  label: string;
  value: ReactNode;
  /** Occupe toute la largeur : adresse, remarques. */
  wide?: boolean;
}

/** Informations d'une fiche, en lecture. Une valeur absente est signalée, jamais masquée. */
export function Details({ items }: { items: Detail[] }) {
  const { t } = useI18n();
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(({ label, value, wide }) => (
        <div key={label} className={wide ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
          <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words">
            {value || (
              <span className="text-neutral-500 dark:text-neutral-400">
                {t('common.notSpecified')}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Bloc titré d'une fiche. */
export function DetailSection({
  id,
  title,
  actions,
  children,
}: {
  id: string;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
