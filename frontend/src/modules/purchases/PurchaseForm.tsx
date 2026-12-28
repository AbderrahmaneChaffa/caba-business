import { useState } from 'react';
import { FormProvider } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { z } from 'zod';
import type { OfflineDraft } from '../../services/offline/store';
import { usePWA } from '../../services/pwa/PWAContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CurrencyOptions } from '../../shared/components/CurrencyOptions';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { TripSelect } from '../../shared/components/TripSelect';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import {
  useAll,
  useItem,
  useMutations,
  useOperationRate,
  useSupplierOptions,
  useTripOptions,
} from '../../shared/hooks/useCatalog';
import { useCreateOrKeep, useKeptDraft } from '../../shared/hooks/useCreateOrKeep';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  type Currency,
  type Purchase,
  type SupplierOption,
  type TripOption,
  type Unit,
} from '../../shared/types';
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
import {
  NEW_LINE,
  amountOrEmpty,
  draftLines,
  linePayload,
  lineSchema,
  productsOf,
  toLines,
} from './lineValues';
import { ProductLines } from './ProductLines';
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
  const prepared = useDraft('purchase');
  const kept = useKeptDraft('purchase');
  usePageTitle('module.purchases');

  if (!can(id ? 'edit_purchases' : 'create_purchases'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;
  if (kept.status === 'gone') return <Navigate to="/offline" replace />;

  // Les listes préremplissent la saisie : le formulaire les attend
  const lists = [currencies, units, suppliers, trips];
  const failed = lists.find((query) => query.error) ?? currencies;
  const data =
    currencies.data &&
    units.data &&
    suppliers.data !== undefined &&
    trips.data &&
    kept.status !== 'loading'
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
          <Form key={kept.draft?.id} prepared={prepared} kept={kept.draft} {...options} />
        )
      }
    </QueryView>
  );
}

interface FormProps {
  purchase?: Purchase;
  /** Brouillon de l'assistant, à vérifier. */
  prepared?: Prepared<'purchase'> | undefined;
  /** Saisie gardée sur l'appareil, à corriger ou à compléter. */
  kept?: OfflineDraft | undefined;
  currencies: Currency[];
  units: Unit[];
  suppliers: SupplierOption[];
  trips: TripOption[];
}

const CHARGES = ['discount_amount', 'shipping_cost', 'tax_amount', 'other_charges'] as const;

function Form({ purchase, prepared, kept, currencies, units, suppliers, trips }: FormProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { amount, rate: rateText } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { save } = useMutations('purchases');
  const createOrKeep = useCreateOrKeep('purchase', kept);
  const { isOnline } = usePWA();
  const today = todayIn(currentWorkspace?.timezone);
  const { save: saveSupplier } = useMutations('suppliers');
  const [addingSupplier, setAddingSupplier] = useState(false);
  const can = usePermissions();
  const errorMessage = useErrorMessage();
  const finishDraft = useFinishDraft();
  const draft = prepared?.draft;
  const [products, setProducts] = useState(() =>
    productsOf(purchase?.items ?? draft?.items ?? kept?.products.map((product) => ({ product })))
  );

  /** Devise habituelle du fournisseur, sinon celle du voyage. */
  const usualCurrency = (supplierId: string, tripId: string) =>
    suppliers.find(({ id }) => id === supplierId)?.preferred_currency_id ??
    trips.find(({ id }) => id === tripId)?.currency_id ??
    '';
  const from = {
    supplier: draft?.supplier.match?.id ?? params.get('supplier_id') ?? '',
    trip: draft?.trip.match?.id ?? params.get('trip_id') ?? '',
  };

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
    items: z.array(lineSchema(t)).min(1, t('purchase.lineRequired')),
    discount_amount: money,
    shipping_cost: money,
    tax_amount: money,
    other_charges: money,
    notes: optionalText(t, 5000),
  });
  const initial = {
    supplier_id: purchase?.supplier_id ?? from.supplier,
    trip_id: purchase?.trip_id ?? from.trip,
    order_date: purchase?.order_date ?? draft?.order_date ?? today,
    expected_date: purchase?.expected_date ?? draft?.expected_date ?? '',
    supplier_invoice_number:
      purchase?.supplier_invoice_number ?? draft?.supplier_invoice_number ?? '',
    currency_id:
      purchase?.currency_id ?? draft?.currency_id ?? usualCurrency(from.supplier, from.trip),
    exchange_rate: draft?.exchange_rate ?? '',
    code: purchase?.code ?? '',
    items: purchase
      ? toLines(purchase.items)
      : draft?.items.length
        ? draftLines(draft.items)
        : [NEW_LINE],
    discount_amount: amountOrEmpty((purchase ?? draft)?.discount_amount),
    shipping_cost: amountOrEmpty((purchase ?? draft)?.shipping_cost),
    tax_amount: amountOrEmpty((purchase ?? draft)?.tax_amount),
    other_charges: amountOrEmpty(purchase?.other_charges),
    notes: purchase?.notes ?? '',
  };
  const form = useApiForm(schema, (kept?.values as z.infer<typeof schema> | undefined) ?? initial);
  const { register, watch, setValue, getValues, submit, formError, formState } = form;
  const { errors, isSubmitting } = formState;
  const values = watch();

  const currency = currencies.find(({ id }) => id === values.currency_id);
  const code = currency?.code ?? '';
  const {
    foreign,
    kept: isRateKept,
    known,
    missing,
    rate,
  } = useOperationRate(currency, {
    date: values.order_date,
    tripId: values.trip_id,
    typed: values.exchange_rate,
    saved: purchase,
  });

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

  const proposeCurrency = () => {
    if (!getValues('currency_id'))
      setValue('currency_id', usualCurrency(getValues('supplier_id'), getValues('trip_id')));
  };

  const saveAs = (status?: 'draft' | 'ordered') =>
    submit(async (input) => {
      const payload = {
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
        items: input.items.map(linePayload),
      };
      const chosen = new Set(input.items.map(({ product_id }) => product_id));
      const saved = purchase
        ? await save(purchase.id, payload)
        : await createOrKeep({
            title: suppliers.find(({ id }) => id === input.supplier_id)?.name ?? '',
            date: input.order_date,
            amount: totals?.total ?? null,
            currency: code,
            payload,
            values: input,
            products: Object.values(products).filter(({ id }) => chosen.has(id)),
            files: prepared?.files ?? kept?.files ?? [],
          });
      if (!saved) return;
      toast.success(t('common.saved'));
      if (prepared && !(await finishDraft(prepared, saved.id)))
        toast.error(t('assistant.notAttached'), { duration: 10_000 });
      void navigate(`/purchases/${saved.id}`, { replace: true });
    });

  /** Le nom suffit à ouvrir une fiche ; le reste se complète plus tard. */
  const addSupplier = async (name: string) => {
    setAddingSupplier(true);
    try {
      const { id } = await saveSupplier(undefined, { name });
      setValue('supplier_id', id, { shouldValidate: true });
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
    setAddingSupplier(false);
  };
  const setAndPropose = (field: 'supplier_id' | 'trip_id', id: string) => {
    setValue(field, id, { shouldValidate: true });
    proposeCurrency();
  };

  const back = purchase
    ? { to: `/purchases/${purchase.id}`, label: purchase.code }
    : { to: '/purchases', label: t('module.purchases') };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={purchase ? t('common.editItem', { name: purchase.code }) : t('purchase.new')}
        back={back}
      />
      <PreparedPanel prepared={prepared} />
      <FormProvider {...form}>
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
            <div className="space-y-2">
              <SelectField
                label={t('purchase.supplier')}
                // Un fournisseur ajouté depuis cette page doit pouvoir être sélectionné aussitôt
                key={suppliers.length}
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
              <HeardName
                heard={draft?.supplier.heard}
                isChosen={values.supplier_id !== ''}
                candidates={draft?.supplier.candidates ?? []}
                onPick={(id) => setAndPropose('supplier_id', id)}
              >
                {can('create_suppliers') && (
                  <Button
                    variant="outline"
                    className="py-1.5"
                    loading={addingSupplier}
                    onClick={() => void addSupplier(draft?.supplier.heard ?? '')}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t('assistant.create', { name: draft?.supplier.heard ?? '' })}
                  </Button>
                )}
              </HeardName>
            </div>
            <div className="space-y-2">
              <TripSelect
                current={purchase?.trip_id}
                error={errors.trip_id?.message}
                {...register('trip_id', { onChange: proposeCurrency })}
              />
              <HeardName
                heard={draft?.trip.heard}
                isChosen={values.trip_id !== ''}
                candidates={draft?.trip.candidates ?? []}
                onPick={(id) => setAndPropose('trip_id', id)}
              />
            </div>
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
                    ? t(isRateKept ? 'purchase.rateKept' : 'purchase.rateKnown', {
                        rate: rateText(known),
                      })
                    : !isOnline
                      ? t('offline.rate')
                      : missing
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

          <ProductLines
            id="purchase-lines"
            title={t('purchase.lines')}
            units={units}
            products={products}
            onPick={(product) => setProducts((current) => ({ ...current, [product.id]: product }))}
            usualUnit={(product) => product.purchase_unit_id}
            currency={code}
            previews={previews}
          />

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
      </FormProvider>
    </div>
  );
}
