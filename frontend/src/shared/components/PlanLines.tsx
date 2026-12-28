import { clsx } from 'clsx';
import { Check, Clock } from 'lucide-react';
import { useFeatures } from '../hooks/useFeatures';
import { useI18n } from '../i18n/I18nProvider';
import type { FeatureId } from '../types';

/** Fonctions qui dépendent vraiment de l'offre, et l'état annoncé de celles qui ne sont pas encore ouvertes. */
const FEATURES = [
  { name: 'ai_extraction', needs: 'business_assistant' },
  { name: 'voice_assistant', needs: 'voice_entry' },
  { name: 'ocr', needs: 'invoice_reading' },
  { name: 'multi_currency' },
  { name: 'online_store', needs: 'online_store' },
  { name: 'priority_support' },
] as const satisfies { name: string; needs?: FeatureId }[];

interface PlanLinesProps {
  limits: Record<string, number>;
  features: Record<string, boolean>;
}

/** Ce que comprend une offre : la même liste sur la page des tarifs et dans l'abonnement. */
export function PlanLines({ limits, features }: PlanLinesProps) {
  const { t, formatNumber } = useI18n();
  const megabytes = limits.max_storage_mb ?? 0;
  const states = useFeatures();
  const lines: { text: string; soon?: boolean }[] = [
    { text: t('pricing.users', { count: limits.max_users ?? 0 }) },
    { text: t('pricing.trips', { count: limits.max_trips ?? 0 }) },
    { text: t('pricing.products', { count: limits.max_products ?? 0 }) },
    {
      text: t('pricing.files', {
        amount:
          megabytes < 1000
            ? formatNumber(megabytes, { style: 'unit', unit: 'megabyte' })
            : formatNumber(megabytes / 1000, { style: 'unit', unit: 'gigabyte' }),
      }),
    },
    ...FEATURES.filter(({ name }) => features[name]).map((feature) => ({
      text: t(`pricing.${feature.name}`),
      // Vendre une fonction fermée serait une promesse non tenue
      soon: 'needs' in feature && states[feature.needs] === 'coming_soon',
    })),
  ];

  return (
    <ul className="space-y-2.5 text-sm">
      {lines.map(({ text, soon }) => (
        <li
          key={text}
          className={clsx('flex gap-2.5', soon && 'text-neutral-600 dark:text-neutral-400')}
        >
          {soon ? (
            <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
              aria-hidden="true"
            />
          )}
          <span>
            {text}
            {soon && <span className="block text-xs">{t('soon.badge')}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
