import toast from 'react-hot-toast';
import { z } from 'zod';
import { invoicesApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useInvoiceActions } from '../../shared/hooks/useInvoices';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { InvoiceRef, Sale } from '../../shared/types';

interface SendFormProps {
  sale: Sale;
  invoice: InvoiceRef;
  onClose: () => void;
}

export function SendForm({ sale, invoice, onClose }: SendFormProps) {
  const { t } = useI18n();
  const { store } = useInvoiceActions(sale.id);
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      email: z.string().trim().min(1, t('validation.required')).email(t('validation.email')),
    }),
    { email: sale.customer?.email ?? '' }
  );
  const onSubmit = submit(async ({ email }) => {
    await store((workspaceId) => invoicesApi.send(workspaceId, invoice.id, email));
    toast.success(t('invoice.sent', { email }));
    onClose();
  });

  return (
    <Modal title={t('invoice.sendItem', { number: invoice.number })} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <Field
          label={t('invoice.sendTo')}
          type="email"
          dir="ltr"
          hint={t('invoice.sendHint')}
          error={formState.errors.email?.message}
          {...register('email')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={formState.isSubmitting}>
          {t('invoice.send')}
        </Button>
      </form>
    </Modal>
  );
}
