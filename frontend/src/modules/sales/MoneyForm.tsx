import toast from 'react-hot-toast';
import { z } from 'zod';
import { salesApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PaymentMethod, Sale } from '../../shared/types';
import { isNegative, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';

interface MoneyFormProps {
  sale: Sale;
  onClose: () => void;
}

/** Argent reçu du client, ou rendu si l'entreprise lui en doit après un retour. */
export function MoneyForm(props: MoneyFormProps) {
  const { t } = useI18n();
  const methods = useAll('paymentMethods');
  const isRefund = isNegative(props.sale.balance_due);
  return (
    <Modal title={t(isRefund ? 'sale.refund' : 'sale.pay')} onClose={props.onClose}>
      <QueryView query={methods}>
        {(items) => (
          <Form
            {...props}
            isRefund={isRefund}
            methods={items.filter(({ is_active }) => is_active)}
          />
        )}
      </QueryView>
    </Modal>
  );
}

function Form({
  sale,
  isRefund,
  methods,
  onClose,
}: MoneyFormProps & { isRefund: boolean; methods: PaymentMethod[] }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount } = useAmounts();
  const { store } = useMutations('sales');
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const due = sale.balance_due.replace('-', '');
  const required = z.string().min(1, t('validation.required'));
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      amount: positiveNumber(t),
      payment_method_id: required,
      payment_date: required,
      reference: optionalText(t, 150),
      notes: optionalText(t, 1000),
    }),
    {
      amount: trimDecimal(due),
      payment_method_id: methods.find(({ type }) => type === 'cash')?.id ?? '',
      payment_date: today,
      reference: '',
      notes: '',
    }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    await store((workspaceId, key) =>
      salesApi.pay(
        workspaceId,
        sale.id,
        {
          type: isRefund ? 'refund' : 'payment',
          ...values,
          amount: decimalOrNull(values.amount),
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
        {t(isRefund ? 'sale.toRefund' : 'sale.toCollect')}{' '}
        <bdi className="font-medium text-neutral-900 dark:text-white">{amount(due)}</bdi>
      </p>
      <DecimalField
        label={t(isRefund ? 'sale.refundedAmount' : 'sale.receivedAmount')}
        error={errors.amount?.message}
        {...register('amount')}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          label={t('purchase.method')}
          error={errors.payment_method_id?.message}
          {...register('payment_method_id')}
        >
          <option value="">{t('common.choose')}</option>
          {methods.map((method) => (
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
