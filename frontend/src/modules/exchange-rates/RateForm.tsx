import toast from 'react-hot-toast';
import { z } from 'zod';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { MANUAL_RATE_TYPES } from '../../shared/types';
import {
  decimalOrNull,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';

interface RateFormProps {
  currencyId: string;
  /** Taux réservé à un voyage. */
  tripId?: string;
  /** Aujourd'hui par défaut. */
  date?: string;
  onClose: () => void;
}

export function RateForm({ currencyId, date, tripId, onClose }: RateFormProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { currentWorkspace } = useWorkspace();
  const currencies = useAll('currencies');
  const { save } = useMutations('exchangeRates');
  const today = todayIn(currentWorkspace?.timezone);

  const schema = z.object({
    currency_id: z.string().min(1, t('validation.required')),
    rate: positiveNumber(t, 8),
    rate_type: z.enum(MANUAL_RATE_TYPES),
    rate_date: z.string().min(1, t('validation.required')),
    source: optionalText(t, 100),
    notes: optionalText(t, 1000),
  });
  const { register, submit, watch, formError, formState } = useApiForm(schema, {
    currency_id: currencyId,
    rate: '',
    rate_type: 'actual' as (typeof MANUAL_RATE_TYPES)[number],
    rate_date: date ?? today,
    source: '',
    notes: '',
  });
  const { errors, isSubmitting } = formState;
  const code = currencies.data?.find(({ id }) => id === watch('currency_id'))?.code;

  const onSubmit = submit(async (values) => {
    await save(undefined, {
      ...values,
      trip_id: tripId ?? null,
      rate: decimalOrNull(values.rate),
      source: textOrNull(values.source),
      notes: textOrNull(values.notes),
    });
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={t(tripId ? 'trip.fixRate' : 'rate.add')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {tripId && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('trip.rateHint')}</p>
        )}
        <SelectField
          label={t('common.currency')}
          key={currencies.data ? 'ready' : 'loading'}
          error={errors.currency_id?.message}
          {...register('currency_id')}
        >
          <option value="">{t('common.choose')}</option>
          {currencies.data
            ?.filter(({ is_base, is_active }) => !is_base && is_active)
            .map((currency) => (
              <option key={currency.id} value={currency.id}>
                {currency.code} · {names.currency(currency)}
              </option>
            ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <DecimalField
            label={t('rate.value', { currency: code ?? t('rate.oneUnit') })}
            error={errors.rate?.message}
            {...register('rate')}
          />
          <Field
            label={t('common.date')}
            type="date"
            max={today}
            error={errors.rate_date?.message}
            {...register('rate_date')}
          />
        </div>
        <SelectField
          label={t('rate.type')}
          hint={t(`rate.hint.${watch('rate_type')}`)}
          error={errors.rate_type?.message}
          {...register('rate_type')}
        >
          {/* Le taux officiel est le même pour tous les voyages */}
          {MANUAL_RATE_TYPES.filter((type) => !tripId || type !== 'official').map((type) => (
            <option key={type} value={type}>
              {t(`rate.type.${type}`)}
            </option>
          ))}
        </SelectField>
        <Field
          label={t('rate.source')}
          placeholder={t('rate.sourceExample')}
          error={errors.source?.message}
          {...register('source')}
        />
        <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
