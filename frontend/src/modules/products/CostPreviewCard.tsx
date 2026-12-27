import { useState } from 'react';
import { z } from 'zod';
import { catalogApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CostPreview, Product, Unit } from '../../shared/types';
import { decimalOrNull, positiveNumber, todayIn } from '../../shared/utils/forms';
import { usableUnits } from './units';

/** Prix d'achat au carton et à la pièce. Tous les calculs sont faits par l'API. */
export function CostPreviewCard({ product, units }: { product: Product; units: Unit[] }) {
  const { t, formatNumber, formatDate } = useI18n();
  const { currentWorkspace } = useWorkspace();
  const names = useReferenceNames();
  const currencies = useAll('currencies');
  const [result, setResult] = useState<{ unit: Unit; preview: CostPreview } | null>(null);
  const packaged = product.packagings.map(({ unit_id }) => unit_id);
  const today = todayIn(currentWorkspace?.timezone);

  const schema = z.object({
    quantity: positiveNumber(t),
    unit_id: z.string().min(1, t('validation.required')),
    total: positiveNumber(t),
    currency_id: z.string().min(1, t('validation.required')),
    date: z.string().min(1, t('validation.required')),
  });
  const { register, submit, formError, formState } = useApiForm(schema, {
    quantity: '',
    unit_id: product.purchase_unit_id ?? packaged[0] ?? product.base_unit_id,
    total: '',
    currency_id: '',
    date: today,
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    setResult(null);
    const preview = await catalogApi.costPreview(currentWorkspace?.id ?? '', product.id, {
      ...values,
      quantity: decimalOrNull(values.quantity),
      total: decimalOrNull(values.total),
    });
    const unit = units.find(({ id }) => id === values.unit_id);
    if (unit) setResult({ unit, preview });
  });

  const money = (value: string, currency: string, digits: number) => (
    <bdi className="whitespace-nowrap">
      {formatNumber(Number(value), { maximumFractionDigits: digits })}{' '}
      {currency === 'DZD' ? t('common.dzd') : currency}
    </bdi>
  );

  return (
    <section aria-labelledby="cost-title" className="card p-5 sm:p-6">
      <h2 id="cost-title" className="font-semibold">
        {t('cost.title')}
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t('cost.hint')}</p>
      <form
        onSubmit={(event) => void onSubmit(event)}
        noValidate
        className="mt-5 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <DecimalField
          label={t('cost.quantity')}
          error={errors.quantity?.message}
          {...register('quantity')}
        />
        <SelectField
          label={t('cost.unit')}
          error={errors.unit_id?.message}
          {...register('unit_id')}
        >
          {usableUnits(units, product.base_unit, packaged).map((unit) => (
            <option key={unit.id} value={unit.id}>
              {names.unit(unit)} ({unit.symbol})
            </option>
          ))}
        </SelectField>
        <DecimalField
          label={t('cost.total')}
          error={errors.total?.message}
          {...register('total')}
        />
        <SelectField
          label={t('common.currency')}
          error={errors.currency_id?.message}
          {...register('currency_id')}
        >
          <option value="">{t('common.choose')}</option>
          {currencies.data
            ?.filter(({ is_active }) => is_active)
            .map((currency) => (
              <option key={currency.id} value={currency.id}>
                {currency.code} · {names.currency(currency)}
              </option>
            ))}
        </SelectField>
        <Field
          label={t('cost.date')}
          type="date"
          max={today}
          error={errors.date?.message}
          {...register('date')}
        />
        <Button
          type="submit"
          variant="secondary"
          loading={isSubmitting}
          className="sm:mt-[1.625rem]"
        >
          {t('cost.compute')}
        </Button>
      </form>
      {formError && (
        <Alert tone="error" className="mt-4">
          {formError}
        </Alert>
      )}

      <div aria-live="polite">
        {result && (
          <div className="mt-6 space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-700">
            <p>
              {t('cost.quantityResult')}{' '}
              <strong>
                {formatNumber(Number(result.preview.base_quantity), { maximumFractionDigits: 6 })}{' '}
                {product.base_unit.symbol}
              </strong>
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-neutral-500 dark:text-neutral-400">
                  <td />
                  <th scope="col" className="pb-2 text-end font-medium">
                    {result.preview.currency}
                  </th>
                  {result.preview.prices_in_base && result.preview.currency !== 'DZD' && (
                    <th scope="col" className="pb-2 text-end font-medium">
                      {t('common.dzd')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['total', t('cost.total'), 2],
                    ['per_unit', t('cost.per', { unit: names.unit(result.unit) }), 4],
                    ['per_base_unit', t('cost.per', { unit: names.unit(product.base_unit) }), 4],
                  ] as const
                )
                  .filter(([key]) => key !== 'per_unit' || result.unit.id !== product.base_unit_id)
                  .map(([key, label, digits]) => (
                    <tr key={key} className="border-t border-neutral-200 dark:border-neutral-800">
                      <th scope="row" className="py-2.5 text-start font-normal">
                        {label}
                      </th>
                      <td className="py-2.5 text-end font-semibold">
                        {money(result.preview.prices[key], result.preview.currency, digits)}
                      </td>
                      {result.preview.prices_in_base && result.preview.currency !== 'DZD' && (
                        <td className="py-2.5 text-end font-semibold">
                          {money(
                            result.preview.prices_in_base[key],
                            result.preview.base_currency,
                            2
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
            {result.preview.rate ? (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('cost.rateUsed', {
                  rate: formatNumber(Number(result.preview.rate.rate), {
                    maximumFractionDigits: 8,
                  }),
                  type: t(`rate.type.${result.preview.rate.rate_type}`),
                  date: formatDate(result.preview.rate.rate_date, {
                    dateStyle: 'medium',
                    timeZone: 'UTC',
                  }),
                })}
              </p>
            ) : (
              !result.preview.prices_in_base && (
                <Alert tone="warning">
                  {t('cost.noRate', { currency: result.preview.currency })}
                </Alert>
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}
