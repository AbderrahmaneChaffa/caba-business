import { Link } from 'react-router-dom';
import { CaseBadge } from '../../../shared/components/CaseThread';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminCase } from '../../../shared/types';

/** Réclamations et signalements, une ligne chacun. */
export function CaseList({ cases, label }: { cases: AdminCase[]; label: string }) {
  const { t, formatDate } = useI18n();
  return (
    <ul aria-label={label} className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {cases.map((item) => (
        <li
          key={item.id}
          className="relative flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4 hover:bg-neutral-50 dark:hover:bg-neutral-900 sm:px-5"
        >
          <div className="min-w-0">
            <Link
              to={`/admin/market/cases/${item.id}`}
              className="break-words font-medium after:absolute after:inset-0"
            >
              {t(`case.reason.${item.reason}`)}
            </Link>
            <p className="break-words text-sm text-neutral-600 dark:text-neutral-400">
              <bdi className="block">{item.subject}</bdi>
              {item.subject !== item.store.name && <bdi className="block">{item.store.name}</bdi>}
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t(`adminMarket.${item.kind}From`, {
                date: formatDate(item.created_at, { dateStyle: 'medium' }),
              })}
            </p>
          </div>
          <span className="flex flex-wrap gap-1.5">
            {item.kind === 'claim' && item.status === 'open' && !item.is_answered && (
              <span className="badge-destructive">{t('adminMarket.unanswered')}</span>
            )}
            <CaseBadge status={item.status} />
          </span>
        </li>
      ))}
    </ul>
  );
}
