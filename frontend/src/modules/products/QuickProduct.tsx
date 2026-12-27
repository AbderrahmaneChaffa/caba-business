import toast from 'react-hot-toast';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMutations } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product, Unit } from '../../shared/types';
import { decimalOrNull, positiveNumber, requiredText } from '../../shared/utils/forms';
import { packagingUnits } from './units';

interface QuickProductProps {
  name: string;
  /** Unité dans laquelle il est acheté ou vendu, et son contenu s'il est connu. */
  unitId: string;
  content: string;
  units: Unit[];
  onSaved: (product: Product) => void;
  onClose: () => void;
}

/** Créer un produit au milieu d'un achat ou d'une vente : le strict nécessaire pour l'y mettre. */
export function QuickProduct({
  name,
  unitId,
  content,
  units,
  onSaved,
  onClose,
}: QuickProductProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { save } = useMutations('products');
  const active = units.filter(({ is_active }) => is_active);
  const unit = active.find(({ id }) => id === unitId);
  const pieces = active.find(({ symbol }) => symbol === 'pcs');
  /** Un carton, pour un produit compté en pièces : seul le commerçant sait ce qu'il contient. */
  const packagingFor = (baseId: string) =>
    packagingUnits(
      active,
      active.find(({ id }) => id === baseId)
    ).find(({ id }) => id === unitId);

  const { register, watch, submit, formError, formState } = useApiForm(
    z
      .object({
        name: requiredText(t),
        base_unit_id: z.string().min(1, t('validation.required')),
        content: z.string(),
      })
      .superRefine((values, context) => {
        const checked = positiveNumber(t).safeParse(values.content);
        if (packagingFor(values.base_unit_id) && !checked.success)
          context.addIssue({
            code: 'custom',
            path: ['content'],
            message: checked.error.issues[0]?.message ?? t('validation.required'),
          });
      }),
    {
      name,
      // Acheté au kilo, il se compte en kilos ; sinon, à la pièce
      base_unit_id: (unit && unit.type !== 'count' && unit.base_factor ? unit : pieces)?.id ?? '',
      content,
    }
  );
  const { errors, isSubmitting } = formState;
  const baseId = watch('base_unit_id');
  const packaging = packagingFor(baseId);
  const base = active.find(({ id }) => id === baseId);

  const onSubmit = submit(async (values) => {
    const saved = await save(undefined, {
      name: values.name,
      base_unit_id: values.base_unit_id,
      ...(packaging && {
        purchase_unit_id: packaging.id,
        packagings: [{ unit_id: packaging.id, quantity: decimalOrNull(values.content) }],
      }),
    });
    toast.success(t('common.saved'));
    onSaved(saved);
    onClose();
  });

  return (
    <Modal title={t('product.new')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          // Ouverte depuis un achat, elle ne doit pas envoyer aussi le formulaire de l'achat
          event.stopPropagation();
          void onSubmit(event);
        }}
        noValidate
        className="space-y-4"
      >
        <Field label={t('common.name')} error={errors.name?.message} {...register('name')} />
        <SelectField
          label={t('product.baseUnit')}
          hint={t('product.baseUnitHint')}
          error={errors.base_unit_id?.message}
          {...register('base_unit_id')}
        >
          {active.map((item) => (
            <option key={item.id} value={item.id}>
              {names.unit(item)} ({item.symbol})
            </option>
          ))}
        </SelectField>
        {packaging && base && (
          <DecimalField
            label={t('product.contentOf', { name: names.unit(packaging), unit: names.unit(base) })}
            error={errors.content?.message}
            {...register('content')}
          />
        )}
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('product.completeLater')}
        </p>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
