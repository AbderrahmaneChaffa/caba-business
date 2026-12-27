import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PlatformLog } from '../../shared/types';
import { labelFor } from './adminLabels';

const BADGES: Record<PlatformLog['category'], string> = {
  security: 'badge-primary',
  admin: 'badge-warning',
  system: 'badge-destructive',
};

/** Lignes du journal : quoi, sur qui, par qui, quand, d'où et pourquoi. */
export function LogList({ logs, label }: { logs: PlatformLog[]; label: string }) {
  const { t, formatDate } = useI18n();
  return (
    <ul aria-label={label} className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {logs.map((log) => (
        <li key={log.id} className="space-y-1 px-4 py-3 text-sm sm:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={BADGES[log.category]}>{t(`admin.category.${log.category}`)}</span>
            <span className="min-w-0 flex-1 basis-48 break-words">
              <span className="font-medium">{labelFor(t, 'admin.event', log.event)}</span>
              {log.label && log.label !== log.user?.email && (
                <>
                  {' '}
                  <bdi>{log.label}</bdi>
                </>
              )}
            </span>
            <time dateTime={log.at} className="text-neutral-600 dark:text-neutral-400">
              {formatDate(log.at, { dateStyle: 'medium', timeStyle: 'medium' })}
            </time>
          </div>
          <p className="break-words text-neutral-600 dark:text-neutral-400">
            {log.user ? (
              <bdi>
                {log.user.name} ({log.user.email})
              </bdi>
            ) : (
              log.category !== 'system' && t('admin.anonymous')
            )}
            {log.ip_address && (
              <bdi className={log.user || log.category !== 'system' ? 'ms-3' : ''}>
                {log.ip_address}
              </bdi>
            )}
          </p>
          {log.reason && (
            <p className="break-words">
              {t('support.reason')} : <bdi>{log.reason}</bdi>
            </p>
          )}
          {log.details && <LogDetails details={log.details} />}
        </li>
      ))}
    </ul>
  );
}

const show = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Noms techniques tels qu'enregistrés : ils servent à retrouver une valeur, pas à être lus chaque jour. */
function LogDetails({ details }: { details: Record<string, unknown> }) {
  const { t } = useI18n();
  const { before, after } = details;
  const lines =
    isRecord(before) && isRecord(after)
      ? Object.keys(after)
          .filter((key) => show(before[key]) !== show(after[key]))
          .map((key) => `${key}: ${show(before[key])} → ${show(after[key])}`)
      : Object.entries(details).map(([key, value]) => `${key}: ${show(value)}`);

  return (
    <details>
      <summary className="w-fit cursor-pointer py-1 text-neutral-600 dark:text-neutral-400">
        {t('admin.details')}
      </summary>
      <ul dir="ltr" className="space-y-0.5 text-start font-mono text-xs">
        {lines.map((line) => (
          <li key={line} className="break-all">
            {line}
          </li>
        ))}
      </ul>
    </details>
  );
}
