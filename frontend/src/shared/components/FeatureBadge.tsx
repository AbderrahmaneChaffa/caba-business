import { clsx } from 'clsx';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageId } from '../i18n/messages/fr';
import type { FeatureState } from '../types';

const LABELS: Record<FeatureState, MessageId> = {
  available: 'soon.available',
  disabled: 'soon.off',
  coming_soon: 'soon.badge',
};

const TONES: Record<FeatureState, string> = {
  available: 'badge-success',
  disabled: 'badge-warning',
  coming_soon: 'badge bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100',
};

/** Où en est une fonction annoncée. */
export function FeatureBadge({ state, className }: { state: FeatureState; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={clsx(TONES[state], 'shrink-0 whitespace-nowrap', className)}>
      {t(LABELS[state])}
    </span>
  );
}
