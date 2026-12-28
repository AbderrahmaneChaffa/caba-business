import { useWatch } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { catalogApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CurrencyOptions } from '../../shared/components/CurrencyOptions';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations, useSuggestedRate } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Currency, PaymentMethod, Purchase } from '../../shared/types';
import { divide, multiply, parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';

interface PaymentFormProps {
  purchase: Purchase;
  onClose: () => void;
}

export function PaymentForm(props: PaymentFormProps) {
  const { t } = useI18n();
  const currencies = useAll('currencies');
  const methods = useAll('paymentMethods');
  const data =
    currencies.data && methods.data
      ? { currencies: currencies.data, methods: methods.data }
      : undefined;
  return (
    <Modal title={t('purchase.pay')} onClose={props.onClose}>
      <QueryView query={{ ...(currencies.error ? currencies : methods), data }}>
        {(options) => <Form {...props} {...options} />}
      </QueryView>
    </Modal>
  );
}

function Form({
  purchase,
  currencies,
  methods,
  onClose,
}: PaymentFormProps & { currencies: Currency[]; methods: PaymentMethod[] }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount, rate: rateText } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { store } = useMutations('purchases');
  const today = todayIn(currentWorkspace?.timezone);

  const required = z.string().min(1, t('validation.required'));
  const schema = z
    .object({
      amount: positiveNumber(t),
      currency_id: required,
      settled_amount: optionalNumber(t),
      exchange_rate: optionalNumber(t),
      payment_method_id: required,
      payment_date: required,
      reference: optionalText(t, 150),
      notes: optionalText(t, 1000),
    })
    .refine(
      (values) => values.currency_id === purchase.currency_id || values.settled_amount.trim(),
      {
        path: ['settled_amount'],
        message: t('validation.required'),
      }
    );
  const { register, control, submit, formError, formState } = useApiForm(schema, {
    amount: trimDecimal(purchase.balance_due),
    currency_id: purchase.currency_id,
    settled_amount: '',
    exchange_rate: '',
    payment_method_id: '',
    payment_date: today,
    reference: '',
    notes: '',
  });
  const { errors, isSubmitting } = formState;
  const [paid, currencyId, manualRate, date] = useWatch({
    control,
    name: ['amount', 'currency_id', 'exchange_rate', 'payment_date'],
  });
  const currency = currencies.find(({ id }) => id === currencyId);
  const foreign = currency !== undefined && !currency.is_base;
  const sameCurrency = currencyId === purchase.currency_id;
  const known = useSuggestedRate(foreign ? currencyId : '', date, purchase.trip_id ?? '');
  const rate = foreign ? (parseDecimal(manualRate) ?? known.data?.rate ?? null) : '1';
  const value = parseDecimal(paid);
  const dzd = value && rate ? multiply(value, rate) : null;

  const onSubmit = submit(async (values) => {
    await store((workspaceId, key) =>
      catalogApi.payPurchase(
        workspaceId,
        purchase.id,
        {
          ...values,
          amount: decimalOrNull(values.amount),
          settled_amount: sameCurrency ? null : decimalOrNull(values.settled_amount),
          exchange_rate: foreign ? decimalOrNull(values.exchange_rate) : null,
          reference: textOrNull(values.reference),
          notes: textOrNull(values.notes),
        },
        key
      )
    );
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('purchase.remaining')}{' '}
        <bdi className="font-medium text-neutral-900 dark:text-white">
          {amount(purchase.balance_due, purchase.currency.code)}
        </bdi>
      </p>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <DecimalField
          label={t('purchase.paidAmount')}
          error={errors.amount?.message}
          {...register('amount')}
        />
        <SelectField
          label={t('common.currency')}
          error={errors.currency_id?.message}
          {...register('currency_id')}
        >
          <CurrencyOptions current={purchase.currency_id} />
        </SelectField>
        {!sameCurrency && (
          <DecimalField
            label={t('purchase.settledAmount', { currency: purchase.currency.code })}
            hint={
              dzd
                ? t('purchase.settledHint', {
                    rate: amount(divide(dzd, purchase.exchange_rate, 6), purchase.currency.code),
                  })
                : undefined
            }
            className="sm:col-span-2"
            error={errors.settled_amount?.message}
            {...register('settled_amount')}
          />
        )}
        {foreign && (
          <DecimalField
            label={t('purchase.rate', { currency: currency.code })}
            hint={
              known.data?.rate
                ? t('purchase.rateKnown', { rate: rateText(known.data.rate) })
                : known.isFetched
                  ? t('purchase.rateUnknown')
                  : undefined
            }
            className="sm:col-span-2"
            error={errors.exchange_rate?.message}
            {...register('exchange_rate')}
          />
        )}
        <SelectField
          label={t('purchase.method')}
          error={errors.payment_method_id?.message}
          {...register('payment_method_id')}
        >
          <option value="">{t('common.choose')}</option>
          {methods
            .filter(({ is_active }) => is_active)
            .map((method) => (
              <option key={method.id} value={method.id}>
                {names.paymentMethod(method)}
              </option>
            ))}
        </SelectField>
        <Field
          label={t('common.date')}
          type="date"
          max={today}
          error={errors.payment_date?.message}
          {...register('payment_date')}
        />
      </div>
      <p
        role="status"
        className="text-sm font-medium text-teal-800 empty:hidden dark:text-teal-300"
      >
        {foreign && dzd && t('purchase.paidPreview', { rate: amount(dzd) })}
      </p>
      <Field
        label={t('purchase.reference')}
        hint={t('purchase.referenceHint')}
        error={errors.reference?.message}
        {...register('reference')}
      />
      <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" fullWidth loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
