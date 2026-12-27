import toast from 'react-hot-toast';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMutations } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Customer } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalEmail,
  optionalNumber,
  optionalText,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';

interface CustomerFormProps {
  customer?: Customer;
  /** Nom déjà connu d'un nouveau client. */
  name?: string | undefined;
  onSaved?: (customer: Customer) => void;
  onClose: () => void;
}

/** Fiche d'un client, dans une fenêtre : elle s'ouvre aussi au milieu d'une vente. */
export function CustomerForm({ customer, name = '', onSaved, onClose }: CustomerFormProps) {
  const { t } = useI18n();
  const { save } = useMutations('customers');
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      name: requiredText(t),
      phone: optionalText(t, 50),
      code: optionalText(t, 50),
      email: optionalEmail(t),
      city: optionalText(t, 100),
      address: optionalText(t, 1000),
      tax_id: optionalText(t, 100),
      credit_limit: optionalNumber(t),
      notes: optionalText(t, 5000),
    }),
    {
      name: customer?.name ?? name,
      phone: customer?.phone ?? '',
      code: customer?.code ?? '',
      email: customer?.email ?? '',
      city: customer?.city ?? '',
      address: customer?.address ?? '',
      tax_id: customer?.tax_id ?? '',
      credit_limit: trimDecimal(customer?.credit_limit ?? null),
      notes: customer?.notes ?? '',
    }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async ({ name, credit_limit, ...texts }) => {
    const saved = await save(customer?.id, {
      name,
      credit_limit: decimalOrNull(credit_limit),
      ...Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, textOrNull(text)])),
    });
    toast.success(t('common.saved'));
    onSaved?.(saved);
    onClose();
  });

  return (
    <Modal
      title={customer ? t('common.editItem', { name: customer.name }) : t('customer.new')}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          // Ouverte depuis une vente, elle ne doit pas envoyer aussi le formulaire de la vente
          event.stopPropagation();
          void onSubmit(event);
        }}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
      >
        <Field
          label={t('common.name')}
          className="sm:col-span-2"
          error={errors.name?.message}
          {...register('name')}
        />
        <Field
          label={t('common.phone')}
          type="tel"
          dir="ltr"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Field label={t('common.city')} error={errors.city?.message} {...register('city')} />
        <DecimalField
          label={t('customer.creditLimit')}
          hint={t('customer.creditLimitHint')}
          className="sm:col-span-2"
          error={errors.credit_limit?.message}
          {...register('credit_limit')}
        />
        <Field
          label={t('auth.email')}
          type="email"
          dir="ltr"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label={t('customer.taxId')}
          dir="ltr"
          error={errors.tax_id?.message}
          {...register('tax_id')}
        />
        <Field
          label={t('common.address')}
          className="sm:col-span-2"
          error={errors.address?.message}
          {...register('address')}
        />
        <Field
          label={t('common.code')}
          hint={customer ? undefined : t('common.codeHint')}
          dir="ltr"
          className="sm:col-span-2"
          error={errors.code?.message}
          {...register('code')}
        />
        <TextareaField
          label={t('common.notes')}
          className="sm:col-span-2"
          error={errors.notes?.message}
          {...register('notes')}
        />
        {formError && (
          <div className="sm:col-span-2">
            <Alert tone="error">{formError}</Alert>
          </div>
        )}
        <Button type="submit" fullWidth className="sm:col-span-2" loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
