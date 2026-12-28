import { clsx } from 'clsx';
import { useI18n } from '../i18n/I18nProvider';
import { BILLING_CYCLES, type BillingCycle } from '../types';

/** Prix par mois ou par an. */
export function CycleSwitch({
  value,
  label,
  onChange,
}: {
  value: BillingCycle;
  label: string;
  onChange: (value: BillingCycle) => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex flex-wrap rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800"
    >
      {BILLING_CYCLES.map((cycle) => (
        <button
          key={cycle}
          type="button"
          aria-pressed={value === cycle}
          onClick={() => onChange(cycle)}
          className={clsx(
            'min-h-10 rounded-md px-4 text-sm font-medium transition-colors',
            value === cycle
              ? 'bg-white text-neutral-900 shadow-card dark:bg-neutral-950 dark:text-white'
              : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
          )}
        >
          {t(`pricing.${cycle}`)}
        </button>
      ))}
    </div>
  );
}
