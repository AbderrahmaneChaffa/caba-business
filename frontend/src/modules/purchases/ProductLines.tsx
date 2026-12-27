import { useState, type ReactNode } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DecimalField, Field } from '../../shared/components/Field';
import { ProductPicker } from '../../shared/components/ProductPicker';
import { SelectField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PRICE_BASES, type Product, type Unit } from '../../shared/types';
import { divide } from '../../shared/utils/decimal';
import { HeardName } from '../assistant/HeardName';
import { QuickProduct } from '../products/QuickProduct';
import { usableUnits } from '../products/units';
import { NEW_LINE, type LineValues } from './lineValues';
import type { linePreview } from './purchaseMath';

interface ProductLinesProps {
  id: string;
  title: string;
  units: Unit[];
  /** Fiches des produits choisis, par identifiant. */
  products: Record<string, Product>;
  onPick: (product: Product) => void;
  /** Unité proposée quand on choisit un produit. */
  usualUnit: (product: Product) => string | null;
  /** Devise des prix ; vide tant qu'elle n'est pas choisie. */
  currency: string;
  previews: ReturnType<typeof linePreview>[];
  /** Précision affichée sous une ligne. */
  children?: (index: number) => ReactNode;
}

/** Produits, quantités et prix d'un achat ou d'une vente. Le formulaire vient d'un FormProvider. */
export function ProductLines({
  id: sectionId,
  title,
  units,
  products,
  onPick,
  usualUnit,
  currency,
  previews,
  children,
}: ProductLinesProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, unitAmount, quantity: quantityText } = useAmounts();
  const { control, register, watch, setValue, formState } = useFormContext<{
    items: LineValues[];
  }>();
  const { errors } = formState;
  const lines = useFieldArray({ control, name: 'items', keyName: 'key' });
  const values = watch('items');
  const unitById = (id: string) => units.find((unit) => unit.id === id);
  const listError = errors.items?.message ?? errors.items?.root?.message;
  // Le symbole ISO dans une liste déroulante, « DA » pour le dinar
  const currencyName = currency === 'DZD' ? t('common.dzd') : currency;

  /** Ligne pour laquelle on crée un produit. */
  const [creating, setCreating] = useState<number | null>(null);
  const created = creating === null ? undefined : values[creating];

  const allowedUnits = (product: Product | undefined) =>
    usableUnits(units, product?.base_unit, product?.packagings.map(({ unit_id }) => unit_id) ?? []);

  const pick = (index: number, product: Product) => {
    const { heard, product_id, unit_id } = values[index] ?? NEW_LINE;
    onPick(product);
    setValue(`items.${index}.product_id`, product.id, { shouldValidate: true });
    setValue(`items.${index}.variant_id`, '');
    // La quantité entendue compte des cartons : la garder en changeant l'unité dirait autre chose
    const said = heard && !product_id && unit_id;
    setValue(
      `items.${index}.unit_id`,
      said
        ? allowedUnits(product).some(({ id }) => id === said)
          ? said
          : ''
        : (usualUnit(product) ?? product.base_unit_id)
    );
  };

  return (
    <section aria-labelledby={sectionId} className="card space-y-5 p-5 sm:p-6">
      <h2 id={sectionId} className="font-semibold">
        {title}
      </h2>
      <ol className="space-y-6">
        {lines.fields.map((field, index) => {
          const line = values[index] ?? NEW_LINE;
          const product = products[line.product_id];
          const preview = previews[index];
          const lineErrors = errors.items?.[index];
          const allowed = allowedUnits(product);
          const unit = unitById(line.unit_id);
          const variants = product?.variants?.filter(
            ({ id, is_active }) => is_active || id === line.variant_id
          );
          const isBase = line.unit_id === product?.base_unit_id;
          return (
            <li
              key={field.key}
              className="space-y-4 border-t border-neutral-200 pt-5 first:border-0 first:pt-0 dark:border-neutral-800"
            >
              <div className="grid grid-cols-[1fr_auto] items-start gap-3">
                <ProductPicker
                  label={t('purchase.product', { number: index + 1 })}
                  value={product}
                  onChange={(picked) => pick(index, picked)}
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
              <HeardName
                heard={line.heard?.name}
                isChosen={product !== undefined}
                candidates={line.heard?.candidates ?? []}
                onPick={(id) => {
                  const picked = line.heard?.candidates.find((candidate) => candidate.id === id);
                  if (picked) pick(index, picked);
                }}
              >
                {can('create_products') && line.heard && (
                  <Button variant="outline" className="py-1.5" onClick={() => setCreating(index)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t('assistant.create', { name: line.heard.name })}
                  </Button>
                )}
              </HeardName>
              {product && (
                <>
                  <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-4">
                    <DecimalField
                      label={t('purchase.quantity')}
                      error={lineErrors?.quantity?.message}
                      {...register(`items.${index}.quantity`)}
                    />
                    <SelectField
                      label={t('purchase.unit')}
                      key={`unit-${product.id}`}
                      error={lineErrors?.unit_id?.message}
                      {...register(`items.${index}.unit_id`)}
                    >
                      {!line.unit_id && <option value="">{t('common.choose')}</option>}
                      {allowed.map((item) => (
                        <option key={item.id} value={item.id}>
                          {names.unit(item)}
                        </option>
                      ))}
                    </SelectField>
                    <DecimalField
                      label={
                        currency
                          ? t('purchase.priceIn', { currency: currencyName })
                          : t('purchase.price')
                      }
                      error={lineErrors?.unit_price?.message}
                      {...register(`items.${index}.unit_price`)}
                    />
                    <SelectField
                      label={t('purchase.basis')}
                      error={lineErrors?.price_basis?.message}
                      {...register(`items.${index}.price_basis`)}
                    >
                      {PRICE_BASES.filter(
                        // Acheté à la pièce, « par pièce » et « par unité » disent la même chose
                        (basis) => basis !== 'base' || !isBase || line.price_basis === 'base'
                      ).map((basis) => (
                        <option key={basis} value={basis}>
                          {basis === 'total'
                            ? t('purchase.basisTotal')
                            : t('purchase.basisPer', {
                                unit: names
                                  .unit(
                                    basis === 'base'
                                      ? product.base_unit
                                      : (unit ?? product.base_unit)
                                  )
                                  .toLocaleLowerCase(),
                              })}
                        </option>
                      ))}
                    </SelectField>
                    {variants && variants.length > 0 && (
                      <SelectField
                        label={t('purchase.variant')}
                        key={`variant-${product.id}`}
                        className="col-span-2"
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
                  </div>
                  <LineOptions
                    initiallyOpen={field.discount !== '' || field.notes !== ''}
                    hasError={!!lineErrors?.discount || !!lineErrors?.notes}
                  >
                    <div className="mt-3 grid grid-cols-2 items-start gap-3 sm:grid-cols-4">
                      <DecimalField
                        label={t('purchase.discount')}
                        error={lineErrors?.discount?.message}
                        {...register(`items.${index}.discount`)}
                      />
                      <SelectField
                        label={t('purchase.discountType')}
                        {...register(`items.${index}.discount_type`)}
                      >
                        <option value="percent">{t('purchase.discountPercent')}</option>
                        <option value="amount">
                          {currencyName || t('purchase.discountAmount')}
                        </option>
                      </SelectField>
                      <Field
                        label={t('purchase.lineNotes')}
                        className="col-span-2"
                        error={lineErrors?.notes?.message}
                        {...register(`items.${index}.notes`)}
                      />
                    </div>
                  </LineOptions>
                  {preview && (
                    <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        <bdi>
                          {quantityText(preview.base)} {product.base_unit.symbol}
                        </bdi>
                        {' · '}
                        <bdi>
                          {unitAmount(divide(preview.total, preview.base, 8), currency)} /{' '}
                          {product.base_unit.symbol}
                        </bdi>
                      </span>
                      <bdi className="font-medium tabular-nums">
                        {amount(preview.total, currency)}
                      </bdi>
                    </p>
                  )}
                  {children?.(index)}
                </>
              )}
            </li>
          );
        })}
      </ol>
      {listError && <p className="form-field-error">{listError}</p>}
      <Button variant="outline" onClick={() => lines.append(NEW_LINE, { shouldFocus: false })}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('purchase.addLine')}
      </Button>
      {creating !== null && created?.heard && (
        <QuickProduct
          name={created.heard.name}
          unitId={created.unit_id}
          content={created.heard.content}
          units={units}
          onSaved={(product) => pick(creating, product)}
          onClose={() => setCreating(null)}
        />
      )}
    </section>
  );
}

/** Remise et remarque, repliées tant qu'elles ne servent pas. */
function LineOptions({
  initiallyOpen,
  hasError,
  children,
}: {
  initiallyOpen: boolean;
  hasError: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details open={open || hasError} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer rounded text-sm font-medium text-neutral-700 hover:underline dark:text-neutral-300">
        {t('purchase.lineOptions')}
      </summary>
      {children}
    </details>
  );
}
