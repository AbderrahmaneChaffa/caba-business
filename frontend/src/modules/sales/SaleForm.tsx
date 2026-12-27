import { useState } from 'react';
import { FormProvider } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { z } from 'zod';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useItem, useMutations } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useCustomerOptions, useSaleHints } from '../../shared/hooks/useSales';
import { useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CustomerOption, PaymentMethod, Sale, Unit, Warehouse } from '../../shared/types';
import { add, isNegative, isZero, parseDecimal, subtract } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { HeardName } from '../assistant/HeardName';
import { PreparedPanel } from '../assistant/PreparedPanel';
import { useDraft, useFinishDraft, type Prepared } from '../assistant/useDraft';
import { CustomerForm } from '../customers/CustomerForm';
import { WarehouseSelect } from '../inventory/WarehouseSelect';
import {
  NEW_LINE,
  amountOrEmpty,
  draftLines,
  linePayload,
  lineSchema,
  productsOf,
  toLines,
} from '../purchases/lineValues';
import { ProductLines } from '../purchases/ProductLines';
import { lineBase, linePreview, purchasePreview, unitFactor } from '../purchases/purchaseMath';
import { LineHint } from './LineHint';
import { MarginText } from './MarginText';
import { costOf, marginOf } from './saleMath';

/** Vente (sans identifiant), ou reprise d'un brouillon. */
export function SaleForm() {
  const { id } = useParams();
  const { t } = useI18n();
  const can = usePermissions();
  const sale = useItem('sales', id);
  const units = useAll('units');
  const methods = useAll('paymentMethods');
  const customers = useCustomerOptions();
  const seesStock = can('view_inventory');
  const warehouses = useWarehouses(seesStock);
  const prepared = useDraft('sale');
  usePageTitle('module.sales');

  if (!can(id ? 'edit_sales' : 'create_sales'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;

  const failed = [units, methods, customers, warehouses].find((query) => query.error) ?? units;
  const data =
    units.data && methods.data && customers.data && (!seesStock || warehouses.data)
      ? {
          units: units.data,
          methods: methods.data,
          customers: customers.data,
          warehouses: warehouses.data ?? [],
        }
      : undefined;

  return (
    <QueryView query={{ ...failed, data }}>
      {(options) =>
        id ? (
          <QueryView query={sale}>
            {(item) =>
              item.is_editable ? (
                <Form key={item.id} sale={item} {...options} />
              ) : (
                <Alert tone="warning">{t('error.saleLocked')}</Alert>
              )
            }
          </QueryView>
        ) : (
          <Form prepared={prepared} {...options} />
        )
      }
    </QueryView>
  );
}

interface FormProps {
  sale?: Sale;
  /** Brouillon de l'assistant, à vérifier. */
  prepared?: Prepared<'sale'> | undefined;
  units: Unit[];
  methods: PaymentMethod[];
  customers: CustomerOption[];
  warehouses: Warehouse[];
}

const CHARGES = ['discount_amount', 'shipping_cost', 'tax_amount'] as const;
const RECEIVED = ['full', 'part', 'none'] as const;

function Form({ sale, prepared, units, methods, customers, warehouses }: FormProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const names = useReferenceNames();
  const { amount } = useAmounts();
  const { save } = useMutations('sales');
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const finishDraft = useFinishDraft();
  const draft = prepared?.draft;
  const [products, setProducts] = useState(() => productsOf(sale?.items ?? draft?.items));
  const activeMethods = methods.filter(({ is_active }) => is_active);

  const money = optionalNumber(t);
  const form = useApiForm(
    z.object({
      customer_id: z.string(),
      warehouse_id: z.string(),
      sale_date: z.string().min(1, t('validation.required')),
      due_date: z.string(),
      code: optionalText(t, 50),
      items: z.array(lineSchema(t)).min(1, t('purchase.lineRequired')),
      discount_amount: money,
      shipping_cost: money,
      tax_amount: money,
      notes: optionalText(t, 5000),
      received: z.enum(RECEIVED),
      received_amount: money,
      payment_method_id: z.string(),
    }),
    {
      customer_id:
        sale?.customer_id ?? draft?.customer.match?.id ?? params.get('customer_id') ?? '',
      // Le dépôt par défaut est le choix vide de la liste
      warehouse_id: warehouses.find(({ id }) => id === sale?.warehouse_id)?.is_default
        ? ''
        : (sale?.warehouse_id ?? ''),
      sale_date: sale?.sale_date ?? draft?.sale_date ?? today,
      due_date: sale?.due_date ?? draft?.due_date ?? '',
      code: sale?.code ?? '',
      items: sale
        ? toLines(sale.items)
        : draft?.items.length
          ? draftLines(draft.items)
          : [NEW_LINE],
      discount_amount: amountOrEmpty((sale ?? draft)?.discount_amount),
      shipping_cost: amountOrEmpty((sale ?? draft)?.shipping_cost),
      tax_amount: amountOrEmpty((sale ?? draft)?.tax_amount),
      notes: sale?.notes ?? '',
      received: draft?.received ?? ((sale ?? draft)?.due_date ? 'none' : 'full'),
      received_amount: draft?.received_amount ?? '',
      payment_method_id: activeMethods.find(({ type }) => type === 'cash')?.id ?? '',
    }
  );
  const { register, watch, setValue, setError, submit, formError, formState } = form;
  const { errors, isSubmitting } = formState;
  const values = watch();

  const hintOf = useSaleHints(values.items, values.customer_id, values.warehouse_id);
  const unitById = (id: string) => units.find((unit) => unit.id === id);
  const factors = values.items.map((line) => {
    const product = products[line.product_id];
    return product ? unitFactor(product, unitById(line.unit_id)) : null;
  });
  const previews = values.items.map((line, index) => linePreview(line, factors[index] ?? null));
  const bases = values.items.map((line, index) => lineBase(line, factors[index] ?? null));
  const costs = values.items.map((line, index) => {
    // Deux lignes du même produit se partagent le même stock
    const taken = add(
      '0',
      ...bases
        .slice(0, index)
        .flatMap((base, other) =>
          base &&
          values.items[other]?.product_id === line.product_id &&
          values.items[other]?.variant_id === line.variant_id
            ? [base]
            : []
        )
    );
    const hint = hintOf(line);
    const base = bases[index];
    const isKnown = hint?.track_inventory && hint.lots && base;
    return { taken, cost: isKnown ? costOf(hint.lots ?? [], taken, base) : null };
  });
  const totals = purchasePreview(
    previews.flatMap((line) => (line ? [line.total] : [])),
    { ...values, other_charges: '' },
    null
  );
  const isComplete = previews.every((line) => line !== null) && totals !== null;
  const knownCosts = costs.flatMap(({ cost }) => (cost === null ? [] : [cost]));
  const margin =
    isComplete && knownCosts.length === costs.length
      ? marginOf(
          subtract(totals.subtotal, decimalOrNull(values.discount_amount) ?? '0'),
          add('0', ...knownCosts)
        )
      : null;

  const total = totals?.total ?? '0';
  const isFree = isZero(total);
  const paid =
    values.received === 'full'
      ? total
      : values.received === 'part'
        ? (parseDecimal(values.received_amount) ?? '0')
        : '0';
  const rest = subtract(total, paid);
  const customer = customers.find(({ id }) => id === values.customer_id);
  const owed = customer ? add(customer.balance, rest) : '0';
  const isOverLimit =
    customer?.credit_limit != null &&
    !isNegative(rest) &&
    !isZero(rest) &&
    isNegative(subtract(customer.credit_limit, owed));

  /** Ce que le client paie se vérifie seulement quand il emporte la marchandise. */
  const checkPayment = () => {
    if (isFree) return true;
    if (values.received !== 'full' && !values.customer_id) {
      setError('customer_id', { message: t('sale.creditNeedsCustomer') }, { shouldFocus: true });
      return false;
    }
    if (values.received === 'none') return true;
    if (isZero(paid)) {
      setError('received_amount', { message: t('validation.positive') }, { shouldFocus: true });
      return false;
    }
    if (isNegative(rest)) {
      setError('received_amount', { message: t('sale.partTooLarge') }, { shouldFocus: true });
      return false;
    }
    if (!values.payment_method_id) {
      setError('payment_method_id', { message: t('validation.required') }, { shouldFocus: true });
      return false;
    }
    return true;
  };

  const saveAs = (status: 'draft' | 'confirmed') =>
    submit(async (input) => {
      if (status === 'confirmed' && !checkPayment()) return;
      const saved = await save(sale?.id, {
        status,
        ...(input.code.trim() && { code: input.code.trim() }),
        customer_id: textOrNull(input.customer_id),
        warehouse_id: textOrNull(input.warehouse_id),
        sale_date: input.sale_date,
        due_date: input.received === 'full' ? null : textOrNull(input.due_date),
        ...Object.fromEntries(CHARGES.map((name) => [name, decimalOrNull(input[name]) ?? '0'])),
        notes: textOrNull(input.notes),
        items: input.items.map(linePayload),
        ...(status === 'confirmed' &&
          !isZero(paid) && {
            payment: { payment_method_id: input.payment_method_id, amount: paid },
          }),
      });
      toast.success(t(status === 'confirmed' ? 'sale.confirmed' : 'common.saved'));
      if (prepared) await finishDraft(prepared, saved.id);
      void navigate(`/sales/${saved.id}`, { replace: true });
    });

  const back = sale
    ? { to: `/sales/${sale.id}`, label: sale.code }
    : { to: '/sales', label: t('module.sales') };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={sale ? t('common.editItem', { name: sale.code }) : t('sale.new')}
        back={back}
      />
      <PreparedPanel prepared={prepared} />
      <FormProvider {...form}>
        <form
          onSubmit={(event) => void saveAs('confirmed')(event)}
          noValidate
          className="space-y-6"
        >
          <section
            aria-labelledby="sale-info"
            className="card grid items-start gap-5 p-5 sm:grid-cols-2 sm:p-6"
          >
            <h2 id="sale-info" className="font-semibold sm:col-span-2">
              {t('sale.info')}
            </h2>
            <div className="space-y-2">
              <SelectField
                label={t('customer.customer')}
                // Un client ajouté depuis cette page doit pouvoir être sélectionné aussitôt
                key={customers.length}
                error={errors.customer_id?.message}
                {...register('customer_id')}
              >
                <option value="">{t('customer.walkIn')}</option>
                {customers
                  .filter(({ id, is_active }) => is_active || id === sale?.customer_id)
                  .map(({ id, name, code }) => (
                    <option key={id} value={id}>
                      {name} ({code})
                    </option>
                  ))}
              </SelectField>
              <HeardName
                heard={draft?.customer.heard}
                isChosen={values.customer_id !== ''}
                candidates={draft?.customer.candidates ?? []}
                onPick={(id) => setValue('customer_id', id, { shouldValidate: true })}
              />
              {can('manage_customers') && (
                <Button size="sm" variant="outline" onClick={() => setAddingCustomer(true)}>
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('customer.new')}
                </Button>
              )}
            </div>
            <Field
              label={t('sale.date')}
              type="date"
              max={today}
              error={errors.sale_date?.message}
              {...register('sale_date')}
            />
            <WarehouseSelect error={errors.warehouse_id?.message} {...register('warehouse_id')} />
            <Field
              label={t('common.code')}
              hint={sale ? undefined : t('common.codeHint')}
              dir="ltr"
              error={errors.code?.message}
              {...register('code')}
            />
          </section>

          <ProductLines
            id="sale-lines"
            title={t('purchase.lines')}
            units={units}
            products={products}
            onPick={(product) => setProducts((current) => ({ ...current, [product.id]: product }))}
            usualUnit={(product) => product.sale_unit_id}
            currency="DZD"
            previews={previews}
          >
            {(index) => {
              const line = values.items[index];
              const product = line && products[line.product_id];
              const hint = line && hintOf(line);
              return (
                product &&
                hint && (
                  <LineHint
                    product={product}
                    line={line}
                    unit={unitById(line.unit_id)}
                    hint={hint}
                    base={bases[index] ?? null}
                    total={previews[index]?.total ?? null}
                    taken={costs[index]?.taken ?? '0'}
                    cost={costs[index]?.cost ?? null}
                    onUsePrice={(price, basis) => {
                      setValue(`items.${index}.unit_price`, price, { shouldValidate: true });
                      setValue(`items.${index}.price_basis`, basis);
                      setValue(`items.${index}.discount`, '');
                    }}
                    onOffer={(article, price, basis) => {
                      setValue(`items.${index}.offer`, { article, price: price ?? '' });
                      if (price === null) return;
                      setValue(`items.${index}.unit_price`, price, {
                        shouldValidate: price !== '',
                      });
                      setValue(`items.${index}.price_basis`, basis);
                    }}
                  />
                )
              );
            }}
          </ProductLines>

          <section aria-labelledby="sale-charges" className="card space-y-5 p-5 sm:p-6">
            <div>
              <h2 id="sale-charges" className="font-semibold">
                {t('sale.charges')}
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {t('sale.chargesHint')}
              </p>
            </div>
            <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3">
              {CHARGES.map((name) => (
                <DecimalField
                  key={name}
                  label={t(`sale.${name}`)}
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
            <div role="status" className="space-y-1 text-end tabular-nums">
              {isComplete && (
                <>
                  <p className="flex flex-wrap items-baseline justify-end gap-x-3">
                    {t('purchase.total')}
                    <strong className="text-2xl font-semibold">
                      <bdi>{amount(total)}</bdi>
                    </strong>
                  </p>
                  {margin && <MarginText margin={margin} />}
                </>
              )}
            </div>
          </section>

          {!isFree && (
            <section aria-labelledby="sale-received" className="card space-y-4 p-5 sm:p-6">
              <h2 id="sale-received" className="font-semibold">
                {t('sale.received')}
              </h2>
              <fieldset className="flex flex-wrap gap-x-5">
                <legend className="sr-only">{t('sale.received')}</legend>
                {RECEIVED.map((choice) => (
                  <CheckboxField
                    key={choice}
                    type="radio"
                    label={t(`sale.received.${choice}`)}
                    value={choice}
                    {...register('received')}
                  />
                ))}
              </fieldset>
              <div className="grid items-start gap-4 sm:grid-cols-3">
                {values.received === 'part' && (
                  <DecimalField
                    label={t('sale.receivedAmount')}
                    error={errors.received_amount?.message}
                    {...register('received_amount')}
                  />
                )}
                {values.received !== 'none' && (
                  <SelectField
                    label={t('purchase.method')}
                    error={errors.payment_method_id?.message}
                    {...register('payment_method_id')}
                  >
                    <option value="">{t('common.choose')}</option>
                    {activeMethods.map((method) => (
                      <option key={method.id} value={method.id}>
                        {names.paymentMethod(method)}
                      </option>
                    ))}
                  </SelectField>
                )}
                {values.received !== 'full' && (
                  <Field
                    label={t('sale.dueDate')}
                    type="date"
                    min={values.sale_date}
                    error={errors.due_date?.message}
                    {...register('due_date')}
                  />
                )}
              </div>
              {values.received !== 'full' && !customer && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('sale.creditNeedsCustomer')}
                </p>
              )}
              {isOverLimit && (
                <Alert tone="warning">
                  {t('sale.creditWarning', {
                    name: customer.name,
                    amount: amount(owed),
                    budget: amount(customer.credit_limit ?? '0'),
                  })}
                </Alert>
              )}
            </section>
          )}

          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={isSubmitting}>
              {t('sale.confirm')}
            </Button>
            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={(event) => void saveAs('draft')(event)}
            >
              {t('purchase.saveDraft')}
            </Button>
            <Button asChild variant="ghost">
              <Link to={back.to}>{t('common.cancel')}</Link>
            </Button>
          </div>
        </form>
      </FormProvider>
      {addingCustomer && (
        <CustomerForm
          name={values.customer_id ? undefined : (draft?.customer.heard ?? undefined)}
          onSaved={({ id }) => setValue('customer_id', id, { shouldValidate: true })}
          onClose={() => setAddingCustomer(false)}
        />
      )}
    </div>
  );
}
