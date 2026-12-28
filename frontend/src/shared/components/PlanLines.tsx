import { Check } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

/** Fonctions qui dépendent vraiment de l'offre. Une fonction pas encore développée n'est pas annoncée. */
const FEATURES = [
  'ai_extraction',
  'voice_assistant',
  'ocr',
  'multi_currency',
  'priority_support',
] as const;

interface PlanLinesProps {
  limits: Record<string, number>;
  features: Record<string, boolean>;
}

/** Ce que comprend une offre : la même liste sur la page des tarifs et dans l'abonnement. */
export function PlanLines({ limits, features }: PlanLinesProps) {
  const { t, formatNumber } = useI18n();
  const megabytes = limits.max_storage_mb ?? 0;
  const lines = [
    t('pricing.users', { count: limits.max_users ?? 0 }),
    t('pricing.trips', { count: limits.max_trips ?? 0 }),
    t('pricing.products', { count: limits.max_products ?? 0 }),
    t('pricing.files', {
      amount:
        megabytes < 1000
          ? formatNumber(megabytes, { style: 'unit', unit: 'megabyte' })
          : formatNumber(megabytes / 1000, { style: 'unit', unit: 'gigabyte' }),
    }),
    ...FEATURES.filter((feature) => features[feature]).map((feature) => t(`pricing.${feature}`)),
  ];

  return (
    <ul className="space-y-2.5 text-sm">
      {lines.map((line) => (
        <li key={line} className="flex gap-2.5">
          <Check
            className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
            aria-hidden="true"
          />
          {line}
        </li>
      ))}
    </ul>
  );
}
