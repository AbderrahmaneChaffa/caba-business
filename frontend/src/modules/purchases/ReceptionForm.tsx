import toast from 'react-hot-toast';
import { z } from 'zod';
import { inventoryApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useStockActions } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Purchase, PurchaseItem } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { useQuantities } from '../inventory/useQuantities';
import { WarehouseSelect } from '../inventory/WarehouseSelect';
import { remainingIn, remainingOf } from './purchaseMath';
import { DateField } from '../../shared/components/DateField';
import { useOptionBuilders } from '../../shared/hooks/useOptionBuilders';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Ce qui vient d'arriver, en totalité ou en partie. Les pièces entrent en stock à leur coût de revient. */
export function ReceptionForm({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
  const { t } = useI18n();
  const option = useOptionBuilders();
  const names = useReferenceNames();
  const { of } = useQuantities();
  const { run } = useStockActions();
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const expected = (purchase.items ?? []).filter((item) => Number(remainingOf(item)) > 0);

  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({
      scope: z.enum(['all', 'part']),
      items: z.array(z.object({ quantity: optionalNumber(t), unit_id: z.string() })),
      rest: z.enum(['later', 'missing']),
      warehouse_id: z.string(),
      received_date: z.string().min(1, t('validation.required')),
      notes: optionalText(t, 1000),
    }),
    {
      scope: 'all' as 'all' | 'part',
      items: expected.map((item) => {
        const { quantity, unit_id } = remainingIn(item);
        return { quantity: trimDecimal(quantity), unit_id };
      }),
      rest: 'later' as 'later' | 'missing',
      warehouse_id: '',
      received_date: today,
      notes: '',
    }
  );
  const { errors, isSubmitting } = formState;
  const isPart = watch('scope') === 'part';

  const label = ({ product, variant }: PurchaseItem) =>
    [product ? names.product(product) : '—', variant?.name].filter(Boolean).join(' · ');

  const onSubmit = submit(async (values) => {
    await run((workspaceId, key) =>
      inventoryApi.receive(
        workspaceId,
        purchase.id,
        {
          received_date: values.received_date,
          warehouse_id: textOrNull(values.warehouse_id),
          notes: textOrNull(values.notes),
          ...(isPart && {
            rest: values.rest,
            items: expected.map((item, index) => ({
              purchase_item_id: item.id,
              quantity: decimalOrNull(values.items[index]?.quantity ?? '') ?? '0',
              unit_id: values.items[index]?.unit_id,
            })),
          }),
        },
        key
      )
    );
    toast.success(t('reception.done'));
    onClose();
  });

  return (
    <Modal title={t('reception.what')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="sr-only">{t('reception.what')}</legend>
          {(['all', 'part'] as const).map((scope) => (
            <CheckboxField
              key={scope}
              type="radio"
              label={t(`reception.${scope}`)}
              value={scope}
              {...register('scope')}
            />
          ))}
        </fieldset>
        {isPart && (
          <>
            <ul className="space-y-4">
              {expected.map((item, index) => (
                <li
                  key={item.id}
                  className="border-t border-neutral-200 pt-3 dark:border-neutral-700"
                >
                  <p className="break-words font-medium">{label(item)}</p>
                  {item.product && (
                    <p className={muted}>
                      {t('reception.left', {
                        amount: of(remainingOf(item), item.product.base_unit),
                      })}
                    </p>
                  )}
                  <div className="mt-2 grid grid-cols-2 items-start gap-3">
                    <DecimalField
                      label={t('adjust.quantity')}
                      aria-label={t('reception.quantityOf', { name: label(item) })}
                      error={errors.items?.[index]?.quantity?.message}
                      {...register(`items.${index}.quantity`)}
                    />
                    <SelectField
                      label={t('purchase.unit')}
                      options={[
                        option.unit(item.unit),
                        ...(item.product && item.product.base_unit_id !== item.unit_id
                          ? [option.unit(item.product.base_unit)]
                          : []),
                      ]}
                      {...register(`items.${index}.unit_id`)}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <fieldset className="border-t border-neutral-200 pt-3 dark:border-neutral-700">
              <legend className="label float-start w-full">{t('reception.rest')}</legend>
              <div className="clear-both flex flex-wrap gap-x-5">
                <CheckboxField
                  type="radio"
                  label={t('reception.restLater')}
                  value="later"
                  {...register('rest')}
                />
                <CheckboxField
                  type="radio"
                  label={t('reception.restMissing')}
                  value="missing"
                  {...register('rest')}
                />
              </div>
              {watch('rest') === 'missing' && (
                <p className={muted}>{t('reception.restMissingHint')}</p>
              )}
            </fieldset>
          </>
        )}
        <WarehouseSelect error={errors.warehouse_id?.message} {...register('warehouse_id')} />
        <DateField
          label={t('purchase.receivedDate')}
          max={today}
          error={errors.received_date?.message}
          {...register('received_date')}
        />
        <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
        {formError && <Alert tone="error">{formError}</Alert>}
        {(purchase.status === 'draft' || purchase.status === 'ordered') && (
          <p className={muted}>{t('reception.hint')}</p>
        )}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('reception.submit')}
        </Button>
      </form>
    </Modal>
  );
}
