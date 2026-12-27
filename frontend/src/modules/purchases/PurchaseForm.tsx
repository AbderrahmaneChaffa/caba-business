import { useState, type ReactNode } from 'react';
import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CurrencyOptions } from '../../shared/components/CurrencyOptions';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { ProductPicker } from '../../shared/components/ProductPicker';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { TripSelect } from '../../shared/components/TripSelect';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import {
  useAll,
  useItem,
  useMutations,
  useSuggestedRate,
  useSupplierOptions,
  useTripOptions,
} from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  PRICE_BASES,
  type Currency,
  type Product,
  type Purchase,
  type SupplierOption,
  type TripOption,
  type Unit,
} from '../../shared/types';
import { divide, isZero, parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  isPercent,
  optionalNumber,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { usableUnits } from '../products/units';
import { linePreview, purchasePreview, unitFactor } from './purchaseMath';

/** Création (sans identifiant) ou modification d'un achat. */
export function PurchaseForm() {
  const { id } = useParams();
  const { t } = useI18n();
  const can = usePermissions();
  const purchase = useItem('purchases', id);
  const currencies = useAll('currencies');
  const units = useAll('units');
  const suppliers = useSupplierOptions();
  const trips = useTripOptions();
  usePageTitle('module.purchases');

  if (!can(id ? 'edit_purchases' : 'create_purchases'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;

  // Les listes préremplissent la saisie : le formulaire les attend
  const lists = [currencies, units, suppliers, trips];
  const failed = lists.find((query) => query.error) ?? currencies;
  const data =
    currencies.data && units.data && suppliers.data !== undefined && trips.data
      ? {
          currencies: currencies.data,
          units: units.data,
          suppliers: suppliers.data ?? [],
          trips: trips.data,
        }
      : undefined;

  return (
    <QueryView query={{ ...failed, data }}>
      {(options) =>
        id ? (
          <QueryView query={purchase}>
            {(item) =>
              item.is_editable ? (
                <Form key={item.id} purchase={item} {...options} />
              ) : (
                <Alert tone="warning">{t('error.purchaseLocked')}</Alert>
              )
            }
          </QueryView>
        ) : (
          <Form {...options} />
        )
      }
    </QueryView>
  );
}

interface FormProps {
  purchase?: Purchase;
  currencies: Currency[];
  units: Unit[];
  suppliers: SupplierOption[];
  trips: TripOption[];
}

const CHARGES = ['discount_amount', 'shipping_cost', 'tax_amount', 'other_charges'] as const;
const amountOrEmpty = (value: string | undefined) =>
  value === undefined || isZero(value) ? '' : trimDecimal(value);

const NEW_LINE = {
  id: undefined as string | undefined,
  product_id: '',
  variant_id: '',
  unit_id: '',
  quantity: '',
  unit_price: '',
  price_basis: 'unit' as (typeof PRICE_BASES)[number],
  discount: '',
  discount_type: 'percent' as 'percent' | 'amount',
  notes: '',
};

const toLines = (purchase: Purchase | undefined) =>
  (purchase?.items ?? []).map((item) => {
    const percent = !isZero(item.discount_percentage);
    return {
      id: item.id as string | undefined,
      product_id: item.product_id,
      variant_id: item.variant_id ?? '',
      unit_id: item.unit_id,
      quantity: trimDecimal(item.quantity),
      unit_price: trimDecimal(item.unit_price),
      price_basis: item.price_basis,
      discount: amountOrEmpty(percent ? item.discount_percentage : item.discount_amount),
      discount_type:
        percent || isZero(item.discount_amount) ? ('percent' as const) : ('amount' as const),
      notes: item.notes ?? '',
    };
  });

function Form({ purchase, currencies, units, suppliers, trips }: FormProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const names = useReferenceNames();
  const { amount, unitAmount, rate: rateText, quantity: quantityText } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { save } = useMutations('purchases');
  const today = todayIn(currentWorkspace?.timezone);
  const [products, setProducts] = useState<Record<string, Product>>(() =>
    Object.fromEntries(
      (purchase?.items ?? []).flatMap(({ product }) => (product ? [[product.id, product]] : []))
    )
  );

  /** Devise habituelle du fournisseur, sinon celle du voyage. */
  const usualCurrency = (supplierId: string, tripId: string) =>
    suppliers.find(({ id }) => id === supplierId)?.preferred_currency_id ??
    trips.find(({ id }) => id === tripId)?.currency_id ??
    '';
  const from = { supplier: params.get('supplier_id') ?? '', trip: params.get('trip_id') ?? '' };

  const required = z.string().min(1, t('validation.required'));
  const money = optionalNumber(t);
  const schema = z.object({
    supplier_id: required,
    trip_id: z.string(),
    order_date: required,
    expected_date: z.string(),
    supplier_invoice_number: optionalText(t, 100),
    currency_id: required,
    exchange_rate: money,
    code: optionalText(t, 50),
    items: z
      .array(
        z
          .object({
            id: z.string().optional(),
            product_id: required,
            variant_id: z.string(),
            unit_id: required,
            quantity: positiveNumber(t),
            unit_price: required.refine(
              (value) => parseDecimal(value) !== null,
              t('validation.number')
            ),
            price_basis: z.enum(PRICE_BASES),
            discount: money,
            discount_type: z.enum(['percent', 'amount']),
            notes: optionalText(t, 500),
          })
          .refine(
            ({ discount, discount_type }) =>
              discount_type === 'amount' || !discount.trim() || isPercent(discount),
            { path: ['discount'], message: t('validation.percent') }
          )
      )
      .min(1, t('purchase.lineRequired')),
    discount_amount: money,
    shipping_cost: money,
    tax_amount: money,
    other_charges: money,
    notes: optionalText(t, 5000),
  });
  const { register, control, watch, setValue, getValues, submit, formError, formState } =
    useApiForm(schema, {
      supplier_id: purchase?.supplier_id ?? from.supplier,
      trip_id: purchase?.trip_id ?? from.trip,
      order_date: purchase?.order_date ?? today,
      expected_date: purchase?.expected_date ?? '',
      supplier_invoice_number: purchase?.supplier_invoice_number ?? '',
      currency_id: purchase?.currency_id ?? usualCurrency(from.supplier, from.trip),
      exchange_rate: '',
      code: purchase?.code ?? '',
      items: purchase ? toLines(purchase) : [NEW_LINE],
      discount_amount: amountOrEmpty(purchase?.discount_amount),
      shipping_cost: amountOrEmpty(purchase?.shipping_cost),
      tax_amount: amountOrEmpty(purchase?.tax_amount),
      other_charges: amountOrEmpty(purchase?.other_charges),
      notes: purchase?.notes ?? '',
    });
  const { errors, isSubmitting } = formState;
  const lines = useFieldArray({ control, name: 'items', keyName: 'key' });
  const values = watch();

  const currency = currencies.find(({ id }) => id === values.currency_id);
  const code = currency?.code ?? '';
  const foreign = currency !== undefined && !currency.is_base;
  // À la modification, l'achat garde son taux tant que sa devise ne change pas
  const kept = purchase?.currency_id === values.currency_id ? purchase.exchange_rate : null;
  const suggested = useSuggestedRate(
    foreign && !kept ? values.currency_id : '',
    values.order_date,
    values.trip_id
  );
  const known = kept ?? suggested.data?.rate ?? null;
  const rate = foreign ? (parseDecimal(values.exchange_rate) ?? known) : currency ? '1' : null;

  const unitById = (id: string) => units.find((unit) => unit.id === id);
  const previews = values.items.map((line) => {
    const product = products[line.product_id];
    return product ? linePreview(line, unitFactor(product, unitById(line.unit_id))) : null;
  });
  const totals = purchasePreview(
    previews.flatMap((line) => (line ? [line.total] : [])),
    values,
    rate
  );

  const pickProduct = (index: number, product: Product) => {
    setProducts((current) => ({ ...current, [product.id]: product }));
    setValue(`items.${index}.product_id`, product.id, { shouldValidate: true });
    setValue(`items.${index}.variant_id`, '');
    setValue(`items.${index}.unit_id`, product.purchase_unit_id ?? product.base_unit_id);
  };
  const proposeCurrency = () => {
    if (!getValues('currency_id'))
      setValue('currency_id', usualCurrency(getValues('supplier_id'), getValues('trip_id')));
  };

  const saveAs = (status?: 'draft' | 'ordered') =>
    submit(async (input) => {
      const saved = await save(purchase?.id, {
        ...(status && { status }),
        ...(input.code.trim() && { code: input.code.trim() }),
        supplier_id: input.supplier_id,
        trip_id: textOrNull(input.trip_id),
        order_date: input.order_date,
        expected_date: textOrNull(input.expected_date),
        supplier_invoice_number: textOrNull(input.supplier_invoice_number),
        currency_id: input.currency_id,
        exchange_rate: foreign ? decimalOrNull(input.exchange_rate) : null,
        ...Object.fromEntries(CHARGES.map((name) => [name, decimalOrNull(input[name]) ?? '0'])),
        notes: textOrNull(input.notes),
        items: input.items.map((line) => ({
          ...(line.id && { id: line.id }),
          product_id: line.product_id,
          variant_id: textOrNull(line.variant_id),
          unit_id: line.unit_id,
          quantity: decimalOrNull(line.quantity),
          unit_price: decimalOrNull(line.unit_price),
          price_basis: line.price_basis,
          // Une seule des deux formes de remise
          [line.discount_type === 'percent' ? 'discount_percentage' : 'discount_amount']:
            decimalOrNull(line.discount) ?? '0',
          notes: textOrNull(line.notes),
        })),
      });
      toast.success(t('common.saved'));
      void navigate(`/purchases/${saved.id}`, { replace: true });
    });

  const back = purchase
    ? { to: `/purchases/${purchase.id}`, label: purchase.code }
    : { to: '/purchases', label: t('module.purchases') };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={purchase ? t('common.editItem', { name: purchase.code }) : t('purchase.new')}
        back={back}
      />
      <form
        onSubmit={(event) => void saveAs(purchase ? undefined : 'ordered')(event)}
        noValidate
        className="space-y-6"
      >
        <section
          aria-labelledby="purchase-info"
          className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
        >
          <h2 id="purchase-info" className="font-semibold sm:col-span-2">
            {t('purchase.info')}
          </h2>
          <SelectField
            label={t('purchase.supplier')}
            error={errors.supplier_id?.message}
            {...register('supplier_id', { onChange: proposeCurrency })}
          >
            <option value="">{t('common.choose')}</option>
            {suppliers
              .filter(({ id, is_active }) => is_active || id === purchase?.supplier_id)
              .map(({ id, name, code: supplierCode }) => (
                <option key={id} value={id}>
                  {name} ({supplierCode})
                </option>
              ))}
          </SelectField>
          <TripSelect
            current={purchase?.trip_id}
            error={errors.trip_id?.message}
            {...register('trip_id', { onChange: proposeCurrency })}
          />
          <Field
            label={t('purchase.orderDate')}
            type="date"
            max={today}
            error={errors.order_date?.message}
            {...register('order_date')}
          />
          <Field
            label={t('purchase.expectedDate')}
            type="date"
            error={errors.expected_date?.message}
            {...register('expected_date')}
          />
          <SelectField
            label={t('common.currency')}
            error={errors.currency_id?.message}
            {...register('currency_id')}
          >
            <CurrencyOptions current={purchase?.currency_id} />
          </SelectField>
          {foreign && (
            <DecimalField
              label={t('purchase.rate', { currency: code })}
              hint={
                known
                  ? t(kept ? 'purchase.rateKept' : 'purchase.rateKnown', { rate: rateText(known) })
                  : suggested.isFetched
                    ? t('purchase.rateUnknown')
                    : undefined
              }
              error={errors.exchange_rate?.message}
              {...register('exchange_rate')}
            />
          )}
          <Field
            label={t('purchase.invoiceNumber')}
            dir="ltr"
            error={errors.supplier_invoice_number?.message}
            {...register('supplier_invoice_number')}
          />
          <Field
            label={t('common.code')}
            hint={purchase ? undefined : t('common.codeHint')}
            dir="ltr"
            error={errors.code?.message}
            {...register('code')}
          />
        </section>

        <section aria-labelledby="purchase-lines" className="card space-y-5 p-5 sm:p-6">
          <h2 id="purchase-lines" className="font-semibold">
            {t('purchase.lines')}
          </h2>
          <ol className="space-y-6">
            {lines.fields.map((field, index) => {
              const line = values.items[index] ?? NEW_LINE;
              const product = products[line.product_id];
              const preview = previews[index];
              const lineErrors = errors.items?.[index];
              const packaged = product?.packagings.map(({ unit_id }) => unit_id) ?? [];
              const allowed = usableUnits(units, product?.base_unit, packaged);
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
                      onChange={(picked) => pickProduct(index, picked)}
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
                          {allowed.map((item) => (
                            <option key={item.id} value={item.id}>
                              {names.unit(item)}
                            </option>
                          ))}
                        </SelectField>
                        <DecimalField
                          label={
                            code ? t('purchase.priceIn', { currency: code }) : t('purchase.price')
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
                            <option value="amount">{code || t('purchase.discountAmount')}</option>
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
                              {unitAmount(divide(preview.total, preview.base, 8), code)} /{' '}
                              {product.base_unit.symbol}
                            </bdi>
                          </span>
                          <bdi className="font-medium tabular-nums">
                            {amount(preview.total, code)}
                          </bdi>
                        </p>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          {(errors.items?.message ?? errors.items?.root?.message) && (
            <p className="form-field-error">
              {errors.items?.message ?? errors.items?.root?.message}
            </p>
          )}
          <Button variant="outline" onClick={() => lines.append(NEW_LINE, { shouldFocus: false })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('purchase.addLine')}
          </Button>
        </section>

        <section aria-labelledby="purchase-charges" className="card space-y-5 p-5 sm:p-6">
          <div>
            <h2 id="purchase-charges" className="font-semibold">
              {t('purchase.charges')}
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('purchase.chargesHint')}
            </p>
          </div>
          <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-4">
            {CHARGES.map((name) => (
              <DecimalField
                key={name}
                label={t(`purchase.${name}`)}
                error={errors[name]?.message}
                {...register(name)}
              />
            ))}
          </div>
          <TextareaField
            label={t('common.notes')}
            error={errors.notes?.message}
            {...register('notes')}
          />
          <dl role="status" className="space-y-1 text-end tabular-nums">
            {totals && code && (
              <>
                <div className="flex justify-end gap-3 text-sm text-neutral-600 dark:text-neutral-400">
                  <dt>{t('purchase.subtotal')}</dt>
                  <dd>
                    <bdi>{amount(totals.subtotal, code)}</bdi>
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-end gap-x-3">
                  <dt>{t('purchase.total')}</dt>
                  <dd className="text-2xl font-semibold">
                    <bdi>{amount(totals.total, code)}</bdi>
                  </dd>
                </div>
                {foreign && totals.dzd && (
                  <div className="text-neutral-600 dark:text-neutral-400">
                    <dt className="sr-only">{t('purchase.totalDzd')}</dt>
                    <dd>
                      <bdi>{amount(totals.dzd)}</bdi>
                    </dd>
                  </div>
                )}
              </>
            )}
          </dl>
        </section>

        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={isSubmitting}>
            {t(purchase ? 'common.save' : 'purchase.saveOrder')}
          </Button>
          {!purchase && (
            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={(event) => void saveAs('draft')(event)}
            >
              {t('purchase.saveDraft')}
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link to={back.to}>{t('common.cancel')}</Link>
          </Button>
        </div>
      </form>
    </div>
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
