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
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Conversion } from '../../shared/types';
import { decimalOrNull, positiveNumber, todayIn } from '../../shared/utils/forms';

/** Conversion au taux applicable à une date. Le calcul est fait par l'API. */
export function Converter() {
  const { t, formatNumber } = useI18n();
  const { currentWorkspace } = useWorkspace();
  const currencies = useAll('currencies');
  const [result, setResult] = useState<Conversion | null>(null);
  const today = todayIn(currentWorkspace?.timezone);

  const required = z.string().min(1, t('validation.required'));
  const schema = z.object({
    amount: positiveNumber(t),
    from: required,
    to: required,
    date: required,
  });
  const { register, submit, formError, formState } = useApiForm(schema, {
    amount: '',
    from: '',
    to: '',
    date: today,
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    setResult(null);
    setResult(
      await catalogApi.convert(currentWorkspace?.id ?? '', {
        ...values,
        amount: decimalOrNull(values.amount) ?? '',
      })
    );
  });
  const amount = (value: string, digits: number) =>
    formatNumber(Number(value), { maximumFractionDigits: digits });
  const options = (
    <>
      <option value="">{t('common.choose')}</option>
      {currencies.data
        ?.filter(({ is_active }) => is_active)
        .map(({ id, code }) => (
          <option key={id} value={id}>
            {code}
          </option>
        ))}
    </>
  );

  return (
    <section aria-labelledby="converter" className="card p-5 sm:p-6">
      <h2 id="converter" className="font-semibold">
        {t('converter.title')}
      </h2>
      <form
        onSubmit={(event) => void onSubmit(event)}
        noValidate
        className="mt-4 grid grid-cols-2 items-start gap-4"
      >
        <DecimalField
          label={t('converter.amount')}
          error={errors.amount?.message}
          className="col-span-2"
          {...register('amount')}
        />
        <SelectField label={t('converter.from')} error={errors.from?.message} {...register('from')}>
          {options}
        </SelectField>
        <SelectField label={t('converter.to')} error={errors.to?.message} {...register('to')}>
          {options}
        </SelectField>
        <Field
          label={t('converter.date')}
          type="date"
          max={today}
          error={errors.date?.message}
          className="col-span-2"
          {...register('date')}
        />
        <Button type="submit" variant="secondary" loading={isSubmitting} className="col-span-2">
          {t('converter.submit')}
        </Button>
      </form>
      {formError && (
        <Alert tone="error" className="mt-4">
          {formError}
        </Alert>
      )}
      <div aria-live="polite">
        {result && (
          <p className="mt-5 border-t border-neutral-200 pt-4 dark:border-neutral-700">
            <bdi className="block text-xl font-semibold">
              {amount(result.result, 4)} {result.to}
            </bdi>
            <bdi className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400">
              1 {result.from} = {amount(result.rate, 8)} {result.to}
            </bdi>
          </p>
        )}
      </div>
    </section>
  );
}
