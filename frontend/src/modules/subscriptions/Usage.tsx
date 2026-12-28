import { clsx } from 'clsx';
import { DetailSection } from '../../shared/components/Details';
import { useIsComingSoon } from '../../shared/hooks/useFeatures';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { USAGE_METERS, type SubscriptionState } from '../../shared/types';

/** Consommation face aux limites de l'offre. */
export function Usage({ usage }: { usage: SubscriptionState['usage'] }) {
  const { t, formatNumber } = useI18n();
  const isAssistantSoon = useIsComingSoon('business_assistant');
  const meters = USAGE_METERS.filter((key) => key !== 'ai_tokens' || !isAssistantSoon);
  return (
    <DetailSection id="usage" title={t('subscription.usage')}>
      <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {meters.map((key) => {
          const { used, maximum } = usage[key];
          const share = maximum ? Math.min(100, (used / maximum) * 100) : 0;
          const label = t(`subscription.usage.${key}`);
          return (
            <li key={key}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span>{label}</span>
                <span className="font-medium tabular-nums">
                  {maximum === null
                    ? formatNumber(used)
                    : t('subscription.usageOf', {
                        amount: formatNumber(used),
                        total: formatNumber(maximum),
                      })}
                </span>
              </div>
              {maximum !== null && (
                <div
                  role="meter"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuemax={maximum}
                  aria-valuenow={used}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
                >
                  <div
                    className={clsx(
                      'h-full rounded-full',
                      share >= 90 ? 'bg-amber-600' : 'bg-teal-600'
                    )}
                    style={{ width: `${share}%` }}
                  />
                </div>
              )}
              {maximum !== null && used >= maximum && (
                <p className="mt-1.5 text-sm text-amber-800 dark:text-amber-300">
                  {t('subscription.usageFull')}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </DetailSection>
  );
}
