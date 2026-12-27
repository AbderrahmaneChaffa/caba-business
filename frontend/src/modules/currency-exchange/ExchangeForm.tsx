import toast from 'react-hot-toast';
import { z } from 'zod';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CurrencyOptions } from '../../shared/components/CurrencyOptions';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { TripSelect } from '../../shared/components/TripSelect';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations, useSuggestedRate } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Currency } from '../../shared/types';
import { divide, isZero, multiply, parseDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';

interface ExchangeFormProps {
  tripId?: string;
  /** Devise reçue présélectionnée. */
  currencyId?: string;
  onClose: () => void;
}

export function ExchangeForm(props: ExchangeFormProps) {
  const { t } = useI18n();
  const currencies = useAll('currencies');
  // Le dinar est présélectionné : le formulaire attend la liste des devises
  return (
    <Modal title={t('exchange.new')} onClose={props.onClose}>
      {currencies.data ? (
        <Form {...props} currencies={currencies.data} />
      ) : (
        <div className="skeleton h-64" />
      )}
    </Modal>
  );
}

function Form({
  tripId = '',
  currencyId = '',
  currencies,
  onClose,
}: ExchangeFormProps & { currencies: Currency[] }) {
  const { t } = useI18n();
  const { rate } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { save } = useMutations('currencyExchanges');
  const today = todayIn(currentWorkspace?.timezone);
  const base = currencies.find(({ is_base }) => is_base);

  const required = z.string().min(1, t('validation.required'));
  const schema = z.object({
    exchange_date: required,
    trip_id: z.string(),
    paid_currency_id: required,
    paid_amount: positiveNumber(t),
    paid_rate: optionalNumber(t),
    received_currency_id: required,
    received_amount: positiveNumber(t),
    official_rate: optionalNumber(t),
    provider: optionalText(t, 150),
    notes: optionalText(t, 1000),
  });
  const { register, submit, watch, formError, formState } = useApiForm(schema, {
    exchange_date: today,
    trip_id: tripId,
    paid_currency_id: base?.id ?? '',
    paid_amount: '',
    paid_rate: '',
    received_currency_id: currencyId,
    received_amount: '',
    official_rate: '',
    provider: '',
    notes: '',
  });
  const { errors, isSubmitting } = formState;
  const values = watch();
  const code = (id: string) => currencies.find((currency) => currency.id === id)?.code;
  const paidIsBase = values.paid_currency_id === base?.id;
  const receivedCode = code(values.received_currency_id);
  const official = useSuggestedRate(
    values.received_currency_id,
    values.exchange_date,
    values.trip_id
  ).data?.official_rate;
  const known = useSuggestedRate(
    paidIsBase ? '' : values.paid_currency_id,
    values.exchange_date,
    values.trip_id
  ).data?.rate;

  // Aperçu avant enregistrement : une faute de frappe se voit tout de suite sur le taux
  const paid = parseDecimal(values.paid_amount);
  const received = parseDecimal(values.received_amount);
  const paidRate = paidIsBase ? '1' : (parseDecimal(values.paid_rate) ?? known ?? null);
  const effective =
    paid && received && paidRate && !isZero(received)
      ? divide(multiply(paid, paidRate), received, 8)
      : null;

  const onSubmit = submit(async (input) => {
    await save(undefined, {
      ...input,
      trip_id: textOrNull(input.trip_id),
      paid_amount: decimalOrNull(input.paid_amount),
      paid_rate: paidIsBase ? null : decimalOrNull(input.paid_rate),
      received_amount: decimalOrNull(input.received_amount),
      official_rate: decimalOrNull(input.official_rate),
      provider: textOrNull(input.provider),
      notes: textOrNull(input.notes),
    });
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <DecimalField
          label={t('exchange.paidAmount')}
          error={errors.paid_amount?.message}
          {...register('paid_amount')}
        />
        <SelectField
          label={t('exchange.paidCurrency')}
          error={errors.paid_currency_id?.message}
          {...register('paid_currency_id')}
        >
          <CurrencyOptions />
        </SelectField>
        {!paidIsBase && values.paid_currency_id && (
          <DecimalField
            label={t('exchange.paidRate', { currency: code(values.paid_currency_id) ?? '' })}
            hint={t('exchange.paidRateHint')}
            placeholder={known ? rate(known) : undefined}
            className="sm:col-span-2"
            error={errors.paid_rate?.message}
            {...register('paid_rate')}
          />
        )}
        <DecimalField
          label={t('exchange.receivedAmount')}
          error={errors.received_amount?.message}
          {...register('received_amount')}
        />
        <SelectField
          label={t('exchange.receivedCurrency')}
          error={errors.received_currency_id?.message}
          {...register('received_currency_id')}
        >
          <CurrencyOptions foreignOnly />
        </SelectField>
      </div>
      <p
        role="status"
        className="min-h-6 text-sm font-medium text-teal-800 empty:hidden dark:text-teal-300"
      >
        {effective &&
          receivedCode &&
          t('exchange.effectivePreview', { currency: receivedCode, rate: rate(effective) })}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('common.date')}
          type="date"
          max={today}
          error={errors.exchange_date?.message}
          {...register('exchange_date')}
        />
        <TripSelect error={errors.trip_id?.message} {...register('trip_id')} />
      </div>
      <DecimalField
        label={t('exchange.officialRate', { currency: receivedCode ?? t('rate.oneUnit') })}
        hint={
          official
            ? t('exchange.officialKnown', { rate: rate(official) })
            : t('exchange.officialHint')
        }
        error={errors.official_rate?.message}
        {...register('official_rate')}
      />
      <Field
        label={t('exchange.provider')}
        placeholder={t('exchange.providerExample')}
        error={errors.provider?.message}
        {...register('provider')}
      />
      <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" fullWidth loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
