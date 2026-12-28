import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { inventoryApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { ProductPicker } from '../../shared/components/ProductPicker';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useStockActions } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product, Warehouse } from '../../shared/types';
import {
  decimalOrNull,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { WarehouseSelect } from './WarehouseSelect';

interface TransferFormProps {
  /** Dépôts en service, au moins deux. */
  warehouses: Warehouse[];
  product?: Product;
  /** Dépôt où se trouve ce produit. */
  from?: string | undefined;
  onClose: () => void;
}

const line = (product?: Product) => ({
  product_id: product?.id ?? '',
  variant_id: '',
  unit_id: product?.base_unit_id ?? '',
  quantity: '',
});

/** Marchandise déplacée d'un dépôt à un autre, sans changer de coût. */
export function TransferForm({ warehouses, product, from, onClose }: TransferFormProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { run } = useStockActions();
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const [products, setProducts] = useState<Record<string, Product>>(
    product ? { [product.id]: product } : {}
  );
  const origin = from ?? warehouses.find(({ is_default }) => is_default)?.id ?? '';
  const others = warehouses.filter(({ id }) => id !== origin);

  const required = z.string().min(1, t('validation.required'));
  const schema = z
    .object({
      from_warehouse_id: required,
      to_warehouse_id: required,
      transfer_date: required,
      in_transit: z.boolean(),
      expected_date: z.string(),
      notes: optionalText(t, 1000),
      items: z.array(
        z.object({
          product_id: required,
          variant_id: z.string(),
          unit_id: z.string(),
          quantity: positiveNumber(t),
        })
      ),
    })
    .refine((values) => values.from_warehouse_id !== values.to_warehouse_id, {
      path: ['to_warehouse_id'],
      message: t('transfer.sameWarehouse'),
    });
  const { register, control, submit, watch, setValue, formError, formState } = useApiForm(schema, {
    from_warehouse_id: origin,
    // Un seul autre dépôt : il n'y a rien à choisir
    to_warehouse_id: others.length === 1 ? (others[0]?.id ?? '') : '',
    transfer_date: today,
    in_transit: false,
    expected_date: '',
    notes: '',
    items: [line(product)],
  });
  const { errors, isSubmitting } = formState;
  const lines = useFieldArray({ control, name: 'items', keyName: 'key' });
  const values = watch();

  const onSubmit = submit(async (input) => {
    await run((workspaceId, key) =>
      inventoryApi.transfer(
        workspaceId,
        {
          ...input,
          expected_date: input.in_transit ? textOrNull(input.expected_date) : null,
          notes: textOrNull(input.notes),
          items: input.items.map((item) => ({
            product_id: item.product_id,
            variant_id: textOrNull(item.variant_id),
            unit_id: textOrNull(item.unit_id),
            quantity: decimalOrNull(item.quantity),
          })),
        },
        key
      )
    );
    toast.success(t('transfer.done'));
    onClose();
  });

  return (
    <Modal title={t('transfer.new')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <WarehouseSelect
            choose
            label={t('transfer.from')}
            error={errors.from_warehouse_id?.message}
            {...register('from_warehouse_id')}
          />
          <WarehouseSelect
            choose
            label={t('transfer.to')}
            error={errors.to_warehouse_id?.message}
            {...register('to_warehouse_id')}
          />
        </div>
        <ul className="space-y-4">
          {lines.fields.map((field, index) => {
            const chosen = products[values.items[index]?.product_id ?? ''];
            const lineErrors = errors.items?.[index];
            const variants = chosen?.variants ?? [];
            return (
              <li
                key={field.key}
                className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-700"
              >
                <div className="grid grid-cols-[1fr_auto] items-start gap-3">
                  <ProductPicker
                    label={t('purchase.product', { number: index + 1 })}
                    value={chosen}
                    onChange={(picked) => {
                      setProducts((known) => ({ ...known, [picked.id]: picked }));
                      setValue(`items.${index}.product_id`, picked.id, { shouldValidate: true });
                      setValue(`items.${index}.variant_id`, '');
                      setValue(`items.${index}.unit_id`, picked.base_unit_id);
                    }}
                    error={lineErrors?.product_id?.message}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-7"
                    disabled={lines.fields.length === 1}
                    aria-label={t('purchase.removeLine', { number: index + 1 })}
                    onClick={() => lines.remove(index)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                {chosen && (
                  <>
                    {variants.length > 0 && (
                      <SelectField
                        label={t('purchase.variant')}
                        error={lineErrors?.variant_id?.message}
                        {...register(`items.${index}.variant_id`)}
                      >
                        <option value="">{t('purchase.noVariant')}</option>
                        {variants.map(({ id, name }) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </SelectField>
                    )}
                    <div className="grid grid-cols-2 items-start gap-3">
                      <DecimalField
                        label={t('adjust.quantity')}
                        error={lineErrors?.quantity?.message}
                        {...register(`items.${index}.quantity`)}
                      />
                      <SelectField
                        key={chosen.id}
                        label={t('purchase.unit')}
                        {...register(`items.${index}.unit_id`)}
                      >
                        {[chosen.base_unit, ...chosen.packagings.map(({ unit }) => unit)].map(
                          (unit) => (
                            <option key={unit.id} value={unit.id}>
                              {names.unit(unit)} ({unit.symbol})
                            </option>
                          )
                        )}
                      </SelectField>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <Button variant="outline" onClick={() => lines.append(line())}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('purchase.addLine')}
        </Button>
        <Field
          label={t('transfer.date')}
          type="date"
          max={today}
          error={errors.transfer_date?.message}
          {...register('transfer_date')}
        />
        <div>
          <CheckboxField label={t('transfer.inTransit')} {...register('in_transit')} />
          {values.in_transit && (
            <div className="mt-1 space-y-3">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('transfer.inTransitHint')}
              </p>
              <Field
                label={t('transfer.expected')}
                type="date"
                min={values.transfer_date}
                error={errors.expected_date?.message}
                {...register('expected_date')}
              />
            </div>
          )}
        </div>
        <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('transfer.submit')}
        </Button>
      </form>
    </Modal>
  );
}
