import { useState } from 'react';
import toast from 'react-hot-toast';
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
import { useProductStock, useStockActions, useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  ADJUSTMENT_REASONS,
  type AdjustmentReason,
  type AdjustmentType,
  type Product,
} from '../../shared/types';
import {
  add,
  isNegative,
  isZero,
  multiply,
  parseDecimal,
  round,
  subtract,
} from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { unitFactor } from '../purchases/purchaseMath';
import { useQuantities } from './useQuantities';
import { WarehouseSelect } from './WarehouseSelect';

const TYPES = Object.keys(ADJUSTMENT_REASONS) as AdjustmentType[];

interface AdjustmentFormProps {
  /** Absent : la personne choisit le produit dans la fenêtre. */
  product?: Product;
  onClose: () => void;
}

/** Comptage, perte, casse ou stock de départ : tout ce qui change le stock hors achat et vente. */
export function AdjustmentForm({ product, onClose }: AdjustmentFormProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const [picked, setPicked] = useState(product);

  return (
    <Modal
      title={product ? t('adjust.of', { name: names.product(product) }) : t('adjust.action')}
      onClose={onClose}
    >
      <div className="space-y-4">
        {!product && (
          <ProductPicker label={t('adjust.product')} value={picked} onChange={setPicked} />
        )}
        {picked &&
          (picked.track_inventory ? (
            <Form key={picked.id} product={picked} onClose={onClose} />
          ) : (
            <Alert tone="info">{t('stock.untracked')}</Alert>
          ))}
      </div>
    </Modal>
  );
}

function Form({ product, onClose }: { product: Product; onClose: () => void }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { of } = useQuantities();
  const { run } = useStockActions();
  const { data: stock } = useProductStock(product.id);
  const { data: warehouses } = useWarehouses();
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const variants = product.variants ?? [];
  const units = [product.base_unit, ...product.packagings.map(({ unit }) => unit)];

  const schema = z
    .object({
      type: z.enum(['correction', 'decrease', 'increase']),
      reason: z.string(),
      variant_id: z.string(),
      warehouse_id: z.string(),
      counted_quantity: z.string(),
      quantity: z.string(),
      unit_id: z.string(),
      unit_cost: optionalNumber(t),
      adjustment_date: z.string().min(1, t('validation.required')),
      notes: optionalText(t, 1000),
    })
    .superRefine(({ type, quantity, counted_quantity }, context) => {
      const [field, text] =
        type === 'correction' ? ['counted_quantity', counted_quantity] : ['quantity', quantity];
      const number = parseDecimal(text);
      const fail = (message: string) =>
        context.addIssue({ code: 'custom', path: [field], message });
      if (!text.trim()) fail(t('validation.required'));
      else if (number === null) fail(t('validation.number'));
      // Compter zéro a un sens ; retirer ou ajouter zéro, non
      else if (type !== 'correction' && isZero(number)) fail(t('validation.positive'));
    });
  const { register, submit, watch, setValue, formError, formState } = useApiForm(schema, {
    type: 'correction' as AdjustmentType,
    reason: 'count_correction',
    variant_id: '',
    warehouse_id: '',
    counted_quantity: '',
    quantity: '',
    unit_id: product.base_unit_id,
    unit_cost: '',
    adjustment_date: today,
    notes: '',
  });
  const { errors, isSubmitting } = formState;
  const values = watch();
  const counts = values.type === 'correction';

  // Ce qu'il y a au même endroit, pour la même variante
  const warehouse =
    values.warehouse_id || warehouses?.find(({ is_default }) => is_default)?.id || null;
  const current =
    stock?.places.find(
      (place) => place.warehouse.id === warehouse && (place.variant?.id ?? '') === values.variant_id
    )?.on_hand ?? '0';
  const typed = parseDecimal(counts ? values.counted_quantity : values.quantity);
  const factor = unitFactor(
    product,
    units.find(({ id }) => id === values.unit_id)
  );
  const entered = typed && factor ? round(multiply(typed, factor), 6) : null;
  const after =
    entered &&
    (counts
      ? entered
      : values.type === 'increase'
        ? add(current, entered)
        : subtract(current, entered));

  // Une seule règle pour les trois boutons : le formulaire ne garde que la dernière déclarée
  const typeField = register('type', {
    onChange: (event: { target: { value: AdjustmentType } }) =>
      setValue('reason', ADJUSTMENT_REASONS[event.target.value][0]),
  });

  const onSubmit = submit(async (input) => {
    await run((workspaceId, key) =>
      inventoryApi.adjust(
        workspaceId,
        {
          product_id: product.id,
          type: input.type,
          reason: input.reason,
          variant_id: textOrNull(input.variant_id),
          warehouse_id: textOrNull(input.warehouse_id),
          unit_id: input.unit_id,
          ...(input.type === 'correction'
            ? { counted_quantity: decimalOrNull(input.counted_quantity) }
            : { quantity: decimalOrNull(input.quantity) }),
          ...(input.type === 'increase' && { unit_cost: decimalOrNull(input.unit_cost) }),
          adjustment_date: input.adjustment_date,
          notes: textOrNull(input.notes),
        },
        key
      )
    );
    toast.success(t('adjust.done'));
    onClose();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <fieldset>
        <legend className="label">{t('adjust.what')}</legend>
        <div className="flex flex-wrap gap-x-5">
          {TYPES.map((type) => (
            <CheckboxField
              key={type}
              type="radio"
              label={t(`adjust.type.${type}`)}
              value={type}
              {...typeField}
            />
          ))}
        </div>
      </fieldset>
      {variants.length > 0 && (
        <SelectField
          label={t('purchase.variant')}
          error={errors.variant_id?.message}
          {...register('variant_id')}
        >
          <option value="">{t('purchase.noVariant')}</option>
          {variants.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      <WarehouseSelect error={errors.warehouse_id?.message} {...register('warehouse_id')} />
      {!counts && (
        <SelectField
          key={values.type}
          label={t('adjust.reason')}
          error={errors.reason?.message}
          {...register('reason')}
        >
          {ADJUSTMENT_REASONS[values.type].map((reason: AdjustmentReason) => (
            <option key={reason} value={reason}>
              {t(`adjust.reason.${reason}`)}
            </option>
          ))}
        </SelectField>
      )}
      <div className="grid grid-cols-2 items-start gap-3">
        <DecimalField
          key={counts ? 'counted' : 'quantity'}
          label={t(counts ? 'adjust.counted' : 'adjust.quantity')}
          error={(counts ? errors.counted_quantity : errors.quantity)?.message}
          {...register(counts ? 'counted_quantity' : 'quantity')}
        />
        <SelectField label={t('purchase.unit')} {...register('unit_id')}>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {names.unit(unit)} ({unit.symbol})
            </option>
          ))}
        </SelectField>
      </div>
      <p
        aria-live="polite"
        className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 dark:text-neutral-400"
      >
        <span>{t('adjust.current', { amount: of(current, product.base_unit) })}</span>
        {after && !isNegative(after) && (
          <span className="font-medium text-neutral-900 dark:text-neutral-100">
            {t('adjust.after', { amount: of(after, product.base_unit) })}
          </span>
        )}
        {after && isNegative(after) && (
          <span className="dark:text-loss-300 font-medium text-loss-700">
            {t('error.insufficientStock')}
          </span>
        )}
      </p>
      {values.type === 'increase' && (
        <DecimalField
          label={t('adjust.unitCost')}
          hint={t('adjust.unitCostHint')}
          error={errors.unit_cost?.message}
          {...register('unit_cost')}
        />
      )}
      <Field
        label={t('common.date')}
        type="date"
        max={today}
        error={errors.adjustment_date?.message}
        {...register('adjustment_date')}
      />
      <Field label={t('common.notes')} error={errors.notes?.message} {...register('notes')} />
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" fullWidth loading={isSubmitting}>
        {t('adjust.submit')}
      </Button>
    </form>
  );
}
