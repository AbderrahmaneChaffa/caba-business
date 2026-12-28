import toast from 'react-hot-toast';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Modal } from '../../shared/components/Modal';
import { ComboboxField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMutations } from '../../shared/hooks/useCatalog';
import { useCustomerOptions } from '../../shared/hooks/useSales';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale } from '../../shared/types';
import { optionalText, textOrNull } from '../../shared/utils/forms';
import { DateField } from '../../shared/components/DateField';
import { useOptionBuilders } from '../../shared/hooks/useOptionBuilders';

/** Ce qui reste modifiable après la confirmation : ni le stock, ni les montants n'en dépendent. */
export function SaleInfoForm({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const { t } = useI18n();
  const option = useOptionBuilders();
  const { save } = useMutations('sales');
  const customers = useCustomerOptions().data ?? [];
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      customer_id: z.string(),
      due_date: z.string(),
      notes: optionalText(t, 5000),
    }),
    {
      customer_id: sale.customer_id ?? '',
      due_date: sale.due_date ?? '',
      notes: sale.notes ?? '',
    }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async (values) => {
    await save(sale.id, {
      customer_id: textOrNull(values.customer_id),
      due_date: textOrNull(values.due_date),
      notes: textOrNull(values.notes),
    });
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={t('common.editItem', { name: sale.code })} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <ComboboxField
          label={t('customer.customer')}
          error={errors.customer_id?.message}
          options={[
            { value: '', label: t('customer.walkIn') },
            ...customers
              .filter(({ id, is_active }) => is_active || id === sale.customer_id)
              .map(option.named),
          ]}
          {...register('customer_id')}
        />
        <DateField
          label={t('sale.dueDate')}
          min={sale.sale_date}
          error={errors.due_date?.message}
          {...register('due_date')}
        />
        <TextareaField
          label={t('common.notes')}
          error={errors.notes?.message}
          {...register('notes')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
