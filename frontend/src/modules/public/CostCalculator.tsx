import { useState } from 'react';
import { clsx } from 'clsx';
import { Field } from '../../shared/components/Field';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import { computeLandedCost, type LandedCostInput } from './landedCost';

const INPUTS: { name: keyof LandedCostInput; label: MessageId; example: string }[] = [
  { name: 'unitPrice', label: 'calc.unitPrice', example: '12' },
  { name: 'rate', label: 'calc.rate', example: '240' },
  { name: 'quantity', label: 'calc.quantity', example: '200' },
  { name: 'fees', label: 'calc.fees', example: '180000' },
  { name: 'margin', label: 'calc.margin', example: '25' },
];

const EXAMPLE = Object.fromEntries(INPUTS.map(({ name, example }) => [name, example])) as Record<
  keyof LandedCostInput,
  string
>;

/** Un champ vide n'est pas un zéro. */
const parse = (value: string) => (value.trim() === '' ? NaN : Number(value));

/** Calcul local et réel du coût de revient, sans enregistrement. */
export function CostCalculator() {
  const { t, formatMoney } = useI18n();
  const [values, setValues] = useState(EXAMPLE);

  const result = computeLandedCost({
    unitPrice: parse(values.unitPrice),
    rate: parse(values.rate),
    quantity: parse(values.quantity),
    fees: parse(values.fees),
    margin: parse(values.margin),
  });
  const money = (value: number | undefined) => (value === undefined ? '—' : formatMoney(value));

  return (
    <section
      aria-labelledby="calculator-title"
      className="rounded-2xl bg-white p-5 text-neutral-900 shadow-modal dark:bg-neutral-900 dark:text-neutral-50 sm:p-7"
    >
      <h2 id="calculator-title" className="text-lg font-semibold">
        {t('calc.title')}
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t('calc.hint')}</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {INPUTS.map(({ name, label }) => (
          <Field
            key={name}
            label={t(label)}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            dir="ltr"
            value={values[name]}
            onChange={(event) =>
              setValues((current) => ({ ...current, [name]: event.target.value }))
            }
            className={clsx('flex flex-col justify-end', name === 'margin' && 'sm:col-span-2')}
          />
        ))}
      </div>

      <output className="mt-6 block border-t border-dashed border-neutral-300 pt-4 text-sm tabular-nums dark:border-neutral-700">
        <Row label={t('calc.goods')} value={money(result?.goods)} />
        <Row label={t('calc.feesPerUnit')} value={money(result?.feesPerUnit)} />
        <Row label={t('calc.cost')} value={money(result?.cost)} strong />
        <span className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg bg-teal-50 px-4 py-3 text-teal-950 dark:bg-teal-950 dark:text-teal-50">
          <span className="font-medium">{t('calc.price')}</span>
          <span className="text-2xl font-semibold tracking-tight">{money(result?.price)}</span>
        </span>
        <span className="mt-1 block">
          <Row label={t('calc.profit')} value={money(result?.totalProfit)} />
        </span>
      </output>
    </section>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <span
      className={clsx(
        'flex items-baseline justify-between gap-4 py-1.5',
        strong && 'font-semibold'
      )}
    >
      <span className={clsx(!strong && 'text-neutral-600 dark:text-neutral-400')}>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </span>
  );
}
