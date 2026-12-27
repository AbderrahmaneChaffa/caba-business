import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useAssistantUsage } from './useAssistant';

/** Part du forfait mensuel déjà utilisée, et par qui. */
export function AssistantUsage() {
  const { t, formatNumber } = useI18n();
  const query = useAssistantUsage();
  return (
    <DetailSection id="assistant-usage" title={t('assistant.usage')}>
      <QueryView query={query}>
        {({ used, maximum, people }) => {
          const share = maximum ? Math.min(100, Math.ceil((used / maximum) * 100)) : 0;
          return (
            <>
              {maximum !== null && (
                <div className="space-y-2">
                  <div
                    role="progressbar"
                    aria-label={t('assistant.usage')}
                    aria-valuenow={share}
                    className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
                  >
                    <div
                      className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                  <p className="text-sm">{t('assistant.usageShare', { rate: share })}</p>
                </div>
              )}
              {people.length === 0 ? (
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('assistant.usageNone')}
                </p>
              ) : (
                <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
                  {people.map(({ id, name, count, failed }) => (
                    <li key={id} className="flex flex-wrap justify-between gap-x-4 py-2">
                      <bdi className="font-medium">{name ?? t('common.notSpecified')}</bdi>
                      <span className="text-neutral-600 dark:text-neutral-400">
                        {t('assistant.requests', { count })}
                        {failed > 0 && `, ${t('assistant.requestsFailed', { count: failed })}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {maximum !== null && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('assistant.usageHint', {
                    number: formatNumber(used),
                    total: formatNumber(maximum),
                  })}
                </p>
              )}
            </>
          );
        }}
      </QueryView>
    </DetailSection>
  );
}
