import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { CountrySelect } from '../../shared/components/CountrySelect';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useItem, useMutations, useSupplierOptions } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  COSTING_METHODS,
  type Product,
  type ProductCategory,
  type SupplierOption,
  type Unit,
} from '../../shared/types';
import { isZero, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';
import { packagingUnits, usableUnits } from './units';

const toValues = (product: Product | undefined, units: Unit[], supplierId: string) => ({
  name: product?.name ?? '',
  name_fr: product?.name_fr ?? '',
  name_ar: product?.name_ar ?? '',
  code: product?.code ?? '',
  barcode: product?.barcode ?? '',
  category_id: product?.category_id ?? '',
  supplier_id: product?.supplier_id ?? supplierId,
  origin_country: product?.origin_country ?? '',
  description: product?.description ?? '',
  base_unit_id: product?.base_unit_id ?? units.find(({ symbol }) => symbol === 'pcs')?.id ?? '',
  purchase_unit_id: product?.purchase_unit_id ?? '',
  sale_unit_id: product?.sale_unit_id ?? '',
  track_inventory: product?.track_inventory ?? true,
  // Zéro veut dire « aucune alerte » : le champ reste alors vide
  min_stock_level:
    product && !isZero(product.min_stock_level) ? trimDecimal(product.min_stock_level) : '',
  costing_method: product?.costing_method ?? 'FIFO',
  weight: trimDecimal(product?.weight ?? null),
  volume: trimDecimal(product?.volume ?? null),
  packagings: (product?.packagings ?? []).map(({ unit_id, quantity }) => ({
    unit_id,
    quantity: trimDecimal(quantity),
  })),
  variants: (product?.variants ?? []).map(({ id, name, code, barcode, is_active }) => ({
    id,
    name,
    code,
    barcode: barcode ?? '',
    is_active,
  })),
});

/** Création (sans identifiant) ou modification d'un produit. */
export function ProductForm() {
  const { id } = useParams();
  const { t } = useI18n();
  const can = usePermissions();
  const product = useItem('products', id);
  const units = useAll('units');
  const categories = useAll('categories');
  const suppliers = useSupplierOptions();
  usePageTitle('module.products');

  if (!can(id ? 'edit_products' : 'create_products'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;

  // Le formulaire s'ouvre quand ses listes sont là : une valeur ne peut pas viser une option absente
  return (
    <QueryView query={units}>
      {(allUnits) => (
        <QueryView query={categories}>
          {(allCategories) => (
            <QueryView query={suppliers}>
              {(allSuppliers) => {
                const lists = {
                  units: allUnits,
                  categories: allCategories,
                  suppliers: allSuppliers,
                };
                return id ? (
                  <QueryView query={product}>
                    {(item) => <Form key={item.id} product={item} {...lists} />}
                  </QueryView>
                ) : (
                  <Form {...lists} />
                );
              }}
            </QueryView>
          )}
        </QueryView>
      )}
    </QueryView>
  );
}

interface FormProps {
  product?: Product;
  units: Unit[];
  categories: ProductCategory[];
  /** Null si le membre n'a pas accès aux fournisseurs : le champ est alors absent. */
  suppliers: SupplierOption[] | null;
}

function Form({ product, units, categories, suppliers }: FormProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const names = useReferenceNames();
  const { save } = useMutations('products');
  const [params] = useSearchParams();
  const canVariants = can('manage_product_variants');
  const canCosting = can('manage_landed_costs');

  const schema = z.object({
    name: requiredText(t),
    name_fr: optionalText(t),
    name_ar: optionalText(t),
    code: optionalText(t, 50),
    barcode: optionalText(t, 50),
    category_id: z.string(),
    supplier_id: z.string(),
    origin_country: z.string(),
    description: optionalText(t, 5000),
    base_unit_id: z.string().min(1, t('validation.required')),
    purchase_unit_id: z.string(),
    sale_unit_id: z.string(),
    track_inventory: z.boolean(),
    min_stock_level: optionalNumber(t),
    costing_method: z.enum(COSTING_METHODS),
    weight: optionalNumber(t),
    volume: optionalNumber(t),
    packagings: z.array(
      z.object({
        unit_id: z.string().min(1, t('validation.required')),
        quantity: positiveNumber(t),
      })
    ),
    variants: z.array(
      z.object({
        id: z.string(),
        name: requiredText(t),
        code: optionalText(t, 60),
        barcode: optionalText(t, 50),
        is_active: z.boolean(),
      })
    ),
  });
  const { register, control, submit, watch, formError, formState } = useApiForm(
    schema,
    toValues(product, units, params.get('supplier_id') ?? '')
  );
  const { errors, isSubmitting } = formState;
  const packagings = useFieldArray({ control, name: 'packagings', keyName: 'key' });
  const variants = useFieldArray({ control, name: 'variants', keyName: 'key' });

  const base = units.find(({ id }) => id === watch('base_unit_id'));
  const packaged = watch('packagings').map(({ unit_id }) => unit_id);
  // Une unité désactivée reste proposée si ce produit l'utilise déjà
  const used = [
    product?.base_unit_id,
    product?.purchase_unit_id,
    product?.sale_unit_id,
    ...(product?.packagings ?? []).map(({ unit_id }) => unit_id),
  ];
  const available = units.filter(({ id, is_active }) => is_active || used.includes(id));
  const unitOptions = (list: Unit[]) =>
    list.map((unit) => (
      <option key={unit.id} value={unit.id}>
        {names.unit(unit)} ({unit.symbol})
      </option>
    ));

  const onSubmit = submit(async (values) => {
    const { variants: rows, supplier_id, costing_method, ...rest } = values;
    const saved = await save(product?.id, {
      ...rest,
      name_fr: textOrNull(values.name_fr),
      name_ar: textOrNull(values.name_ar),
      code: textOrNull(values.code),
      barcode: textOrNull(values.barcode),
      category_id: textOrNull(values.category_id),
      origin_country: textOrNull(values.origin_country),
      description: textOrNull(values.description),
      purchase_unit_id: textOrNull(values.purchase_unit_id),
      sale_unit_id: textOrNull(values.sale_unit_id),
      min_stock_level: decimalOrNull(values.min_stock_level) ?? '0',
      ...(canCosting && { costing_method }),
      weight: decimalOrNull(values.weight),
      volume: decimalOrNull(values.volume),
      packagings: values.packagings.map(({ unit_id, quantity }) => ({
        unit_id,
        quantity: decimalOrNull(quantity),
      })),
      ...(suppliers && { supplier_id: textOrNull(supplier_id) }),
      ...(canVariants && {
        variants: rows.map((row) => ({
          id: textOrNull(row.id),
          name: row.name,
          code: textOrNull(row.code),
          barcode: textOrNull(row.barcode),
          is_active: row.is_active,
        })),
      }),
    });
    toast.success(t('common.saved'));
    void navigate(`/products/${saved.id}`, { replace: true });
  });

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={product ? t('common.editItem', { name: names.product(product) }) : t('product.new')}
        back={
          product
            ? { to: `/products/${product.id}`, label: names.product(product) }
            : { to: '/products', label: t('module.products') }
        }
      />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <section
          aria-labelledby="product-info"
          className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
        >
          <h2 id="product-info" className="font-semibold sm:col-span-2">
            {t('product.info')}
          </h2>
          <Field
            label={t('common.name')}
            error={errors.name?.message}
            className="sm:col-span-2"
            {...register('name')}
          />
          <Field
            label={t('product.nameFr')}
            error={errors.name_fr?.message}
            {...register('name_fr')}
          />
          <Field
            label={t('product.nameAr')}
            dir="rtl"
            error={errors.name_ar?.message}
            {...register('name_ar')}
          />
          <Field
            label={t('common.code')}
            hint={t('common.codeHint')}
            dir="ltr"
            error={errors.code?.message}
            {...register('code')}
          />
          <Field
            label={t('product.barcode')}
            dir="ltr"
            error={errors.barcode?.message}
            {...register('barcode')}
          />
          <SelectField
            label={t('product.category')}
            error={errors.category_id?.message}
            {...register('category_id')}
          >
            <option value="">{t('product.noCategory')}</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          {suppliers && (
            <SelectField
              label={t('product.supplier')}
              error={errors.supplier_id?.message}
              {...register('supplier_id')}
            >
              <option value="">{t('common.notSpecified')}</option>
              {suppliers
                .filter(({ id, is_active }) => is_active || id === product?.supplier_id)
                .map(({ id, name, code }) => (
                  <option key={id} value={id}>
                    {name} ({code})
                  </option>
                ))}
            </SelectField>
          )}
          <CountrySelect
            label={t('product.origin')}
            error={errors.origin_country?.message}
            {...register('origin_country')}
          />
          <TextareaField
            label={t('common.description')}
            error={errors.description?.message}
            className="sm:col-span-2"
            {...register('description')}
          />
        </section>

        <section aria-labelledby="product-units" className="card space-y-5 p-5 sm:p-6">
          <div>
            <h2 id="product-units" className="font-semibold">
              {t('product.units')}
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('product.unitsHint')}
            </p>
          </div>
          <SelectField
            label={t('product.baseUnit')}
            hint={t('product.baseUnitHint')}
            error={errors.base_unit_id?.message}
            {...register('base_unit_id')}
          >
            {unitOptions(available)}
          </SelectField>

          <div>
            <h3 className="label">{t('product.packagings')}</h3>
            <ul className="space-y-3">
              {packagings.fields.map((field, index) => (
                <li
                  key={field.key}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3"
                >
                  <SelectField
                    label={t('product.packaging')}
                    error={errors.packagings?.[index]?.unit_id?.message}
                    {...register(`packagings.${index}.unit_id`)}
                  >
                    <option value="">{t('common.choose')}</option>
                    {unitOptions(packagingUnits(available, base))}
                  </SelectField>
                  <DecimalField
                    label={t('product.content', { unit: base ? names.unit(base) : '' })}
                    error={errors.packagings?.[index]?.quantity?.message}
                    {...register(`packagings.${index}.quantity`)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-6"
                    aria-label={t('product.removePackaging', { number: index + 1 })}
                    onClick={() => packagings.remove(index)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
            {errors.packagings?.message && (
              <p className="form-field-error mt-1.5">{errors.packagings.message}</p>
            )}
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => packagings.append({ unit_id: '', quantity: '' })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('product.addPackaging')}
            </Button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label={t('product.purchaseUnit')}
              error={errors.purchase_unit_id?.message}
              {...register('purchase_unit_id')}
            >
              <option value="">{t('common.notSpecified')}</option>
              {unitOptions(usableUnits(available, base, packaged))}
            </SelectField>
            <SelectField
              label={t('product.saleUnit')}
              error={errors.sale_unit_id?.message}
              {...register('sale_unit_id')}
            >
              <option value="">{t('common.notSpecified')}</option>
              {unitOptions(usableUnits(available, base, packaged))}
            </SelectField>
            <DecimalField
              label={t('product.weight')}
              error={errors.weight?.message}
              {...register('weight')}
            />
            <DecimalField
              label={t('product.volume')}
              error={errors.volume?.message}
              {...register('volume')}
            />
          </div>
        </section>

        <section aria-labelledby="product-stock" className="card space-y-4 p-5 sm:p-6">
          <h2 id="product-stock" className="font-semibold">
            {t('product.stock')}
          </h2>
          <CheckboxField label={t('product.trackInventory')} {...register('track_inventory')} />
          {errors.track_inventory && (
            <p className="form-field-error">{errors.track_inventory.message}</p>
          )}
          {watch('track_inventory') && (
            <div className="grid items-start gap-5 sm:grid-cols-2">
              <DecimalField
                label={t('product.minStock', { unit: base ? names.unit(base) : '' })}
                hint={t('product.minStockHint')}
                error={errors.min_stock_level?.message}
                {...register('min_stock_level')}
              />
              {canCosting && (
                <SelectField
                  label={t('product.costing')}
                  hint={t('product.costingHint')}
                  error={errors.costing_method?.message}
                  {...register('costing_method')}
                >
                  {COSTING_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {t(`product.costing.${method}`)}
                    </option>
                  ))}
                </SelectField>
              )}
            </div>
          )}
        </section>

        <fieldset disabled={!canVariants}>
          <section aria-labelledby="product-variants" className="card space-y-5 p-5 sm:p-6">
            <div>
              <h2 id="product-variants" className="font-semibold">
                {t('product.variants')}
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {t('product.variantsHint')}
              </p>
            </div>
            <ul className="space-y-5">
              {variants.fields.map((field, index) => (
                <li
                  key={field.key}
                  className="grid gap-3 border-t border-neutral-200 pt-4 first:border-0 first:pt-0 dark:border-neutral-700 sm:grid-cols-3"
                >
                  <Field
                    label={t('product.variantName')}
                    error={errors.variants?.[index]?.name?.message}
                    {...register(`variants.${index}.name`)}
                  />
                  <Field
                    label={t('common.code')}
                    dir="ltr"
                    error={errors.variants?.[index]?.code?.message}
                    {...register(`variants.${index}.code`)}
                  />
                  <Field
                    label={t('product.barcode')}
                    dir="ltr"
                    error={errors.variants?.[index]?.barcode?.message}
                    {...register(`variants.${index}.barcode`)}
                  />
                  <div className="flex items-center justify-between gap-3 sm:col-span-3">
                    <CheckboxField
                      label={t('common.active')}
                      {...register(`variants.${index}.is_active`)}
                    />
                    {canVariants && (
                      <Button variant="ghost" onClick={() => variants.remove(index)}>
                        <X className="h-4 w-4" aria-hidden="true" />
                        {t('common.remove')}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {canVariants && (
              <Button
                variant="outline"
                onClick={() =>
                  variants.append({ id: '', name: '', code: '', barcode: '', is_active: true })
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('product.addVariant')}
              </Button>
            )}
          </section>
        </fieldset>

        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={isSubmitting}>
            {t('common.save')}
          </Button>
          <Button asChild variant="outline">
            <Link to={product ? `/products/${product.id}` : '/products'}>{t('common.cancel')}</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
