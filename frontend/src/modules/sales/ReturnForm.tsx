import toast from 'react-hot-toast';
import { z } from 'zod';
import { salesApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMutations } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { RETURN_REASONS, type Sale, type SaleItem } from '../../shared/types';
import { isZero, parseDecimal, subtract } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { useQuantities } from '../inventory/useQuantities';
import { WarehouseSelect } from '../inventory/WarehouseSelect';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';
const leftOf = (item: SaleItem) => subtract(item.quantity_base, item.quantity_returned);

interface ReturnFormProps {
  sale: Sale;
  /** Reçoit la vente à jour : il reste peut-être à rembourser le client. */
  onSaved: (sale: Sale) => void;
  onClose: () => void;
}

/** Marchandise rendue par le client, ligne par ligne, en bon état ou perdue. */
export function ReturnForm({ sale, onSaved, onClose }: ReturnFormProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { of } = useQuantities();
  const { store } = useMutations('sales');
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const returnable = (sale.items ?? []).filter((item) => !isZero(leftOf(item)));

  const { register, submit, watch, formError, setFormError, formState } = useApiForm(
    z.object({
      items: z.array(
        z.object({ quantity: optionalNumber(t), unit_id: z.string(), restock: z.boolean() })
      ),
      reason: z.enum(RETURN_REASONS),
      return_date: z.string().min(1, t('validation.required')),
      warehouse_id: z.string(),
      notes: optionalText(t, 1000),
    }),
    {
      items: returnable.map(({ unit_id }) => ({ quantity: '', unit_id, restock: true })),
      reason: 'defective',
      return_date: today,
      warehouse_id: '',
      notes: '',
    }
  );
  const { errors, isSubmitting } = formState;
  const items = watch('items');
  const isReturned = (index: number) => {
    const quantity = parseDecimal(items[index]?.quantity ?? '');
    return quantity !== null && !isZero(quantity);
  };
  const label = ({ product, variant }: SaleItem) =>
    [product ? names.product(product) : '—', variant?.name].filter(Boolean).join(' · ');

  const onSubmit = submit(async (values) => {
    // Le rang envoyé doit rester celui de la ligne à l'écran, pour y afficher une erreur
    if (!returnable.some((_, index) => isReturned(index))) return setFormError(t('return.nothing'));
    const saved = await store((workspaceId, key) =>
      salesApi.takeBack(
        workspaceId,
        sale.id,
        {
          reason: values.reason,
          return_date: values.return_date,
          warehouse_id: textOrNull(values.warehouse_id),
          notes: textOrNull(values.notes),
          items: returnable.map((item, index) => ({
            sale_item_id: item.id,
            quantity: decimalOrNull(values.items[index]?.quantity ?? '') ?? '0',
            unit_id: values.items[index]?.unit_id,
            restock: values.items[index]?.restock,
          })),
        },
        key
      )
    );
    toast.success(t('return.done'));
    onClose();
    onSaved(saved);
  });

  return (
    <Modal title={t('return.what')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <ul className="space-y-4">
          {returnable.map((item, index) => (
            <li
              key={item.id}
              className="border-t border-neutral-200 pt-3 first:border-0 first:pt-0 dark:border-neutral-700"
            >
              <p className="break-words font-medium">{label(item)}</p>
              {item.product && (
                <p className={muted}>
                  {t('return.left', { amount: of(leftOf(item), item.product.base_unit) })}
                </p>
              )}
              <div className="mt-2 grid grid-cols-2 items-start gap-3">
                <DecimalField
                  label={t('return.quantity')}
                  aria-label={t('return.quantityOf', { name: label(item) })}
                  error={errors.items?.[index]?.quantity?.message}
                  {...register(`items.${index}.quantity`)}
                />
                <SelectField label={t('purchase.unit')} {...register(`items.${index}.unit_id`)}>
                  <option value={item.unit_id}>
                    {names.unit(item.unit)} ({item.unit.symbol})
                  </option>
                  {item.product && item.product.base_unit_id !== item.unit_id && (
                    <option value={item.product.base_unit_id}>
                      {names.unit(item.product.base_unit)} ({item.product.base_unit.symbol})
                    </option>
                  )}
                </SelectField>
              </div>
              {isReturned(index) && (
                <>
                  <CheckboxField
                    label={t('return.restock')}
                    aria-label={t('return.restockOf', { name: label(item) })}
                    {...register(`items.${index}.restock`)}
                  />
                  {!items[index]?.restock && <p className={muted}>{t('return.lostHint')}</p>}
                </>
              )}
            </li>
          ))}
        </ul>
        <div className="grid items-start gap-4 border-t border-neutral-200 pt-4 dark:border-neutral-700 sm:grid-cols-2">
          <SelectField
            label={t('return.reason')}
            error={errors.reason?.message}
            {...register('reason')}
          >
            {RETURN_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {t(`return.reason.${reason}`)}
              </option>
            ))}
          </SelectField>
          <Field
            label={t('return.date')}
            type="date"
            min={sale.sale_date}
            max={today}
            error={errors.return_date?.message}
            {...register('return_date')}
          />
          <WarehouseSelect
            label={t('return.warehouse')}
            className="sm:col-span-2"
            error={errors.warehouse_id?.message}
            {...register('warehouse_id')}
          />
        </div>
        <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('return.submit')}
        </Button>
      </form>
    </Modal>
  );
}
