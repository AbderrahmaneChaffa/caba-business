import type { ControlEvent } from '../../shared/components/ui/useControl';
import toast from 'react-hot-toast';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import type { OfflineDraft } from '../../services/offline/store';
import { usePWA } from '../../services/pwa/PWAContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ComboboxField, TextareaField } from '../../shared/components/SelectField';
import { TripSelect } from '../../shared/components/TripSelect';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import {
  useAll,
  useAllocationPreview,
  useItem,
  useMutations,
  useOperationRate,
  usePage,
  useTripOptions,
} from '../../shared/hooks/useCatalog';
import { useCreateOrKeep, useKeptDraft } from '../../shared/hooks/useCreateOrKeep';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  ALLOCATION_METHODS,
  type AllocationMethod,
  type Currency,
  type Expense,
  type ExpenseCategory,
  type Purchase,
  type TripOption,
} from '../../shared/types';
import { multiply, parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { HeardName } from '../assistant/HeardName';
import { PreparedPanel } from '../assistant/PreparedPanel';
import { useDraft, useFinishDraft, type Prepared } from '../assistant/useDraft';
import { allocationPayload } from './allocation';
import { AllocationFields } from './AllocationFields';
import { CurrencySelect } from '../../shared/components/CurrencySelect';
import { DateField } from '../../shared/components/DateField';
import { useOptionBuilders } from '../../shared/hooks/useOptionBuilders';

/** Création (sans identifiant) ou modification d'une dépense. */
export function ExpenseForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { t } = useI18n();
  const can = usePermissions();
  const expense = useItem('expenses', id);
  const categories = useAll('expenseCategories');
  const currencies = useAll('currencies');
  const trips = useTripOptions();
  const purchaseId = params.get('purchase_id') ?? undefined;
  const purchase = useItem('purchases', purchaseId);
  const prepared = useDraft('expense');
  const kept = useKeptDraft('expense');
  usePageTitle('module.expenses');

  if (!can(id ? 'edit_expenses' : 'create_expenses'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;
  if (kept.status === 'gone') return <Navigate to="/offline" replace />;

  // Les listes préremplissent la saisie : le formulaire les attend
  const lists = [categories, currencies, trips, ...(purchaseId ? [purchase] : [])];
  const failed = lists.find((query) => query.error) ?? categories;
  const data =
    categories.data &&
    currencies.data &&
    trips.data &&
    (!purchaseId || purchase.data) &&
    kept.status !== 'loading'
      ? { categories: categories.data, currencies: currencies.data, trips: trips.data }
      : undefined;

  return (
    <QueryView query={{ ...failed, data }}>
      {(options) =>
        id ? (
          <QueryView query={expense}>
            {(item) =>
              item.status === 'cancelled' ? (
                <Alert tone="warning">{t('error.expenseLocked')}</Alert>
              ) : (
                <Form key={item.id} expense={item} {...options} />
              )
            }
          </QueryView>
        ) : (
          <Form
            key={kept.draft?.id}
            purchase={purchase.data}
            prepared={prepared}
            kept={kept.draft}
            {...options}
          />
        )
      }
    </QueryView>
  );
}

interface FormProps {
  expense?: Expense;
  /** Achat depuis lequel la dépense est ajoutée. */
  purchase?: Purchase | undefined;
  /** Brouillon de l'assistant, à vérifier. */
  prepared?: Prepared<'expense'> | undefined;
  /** Saisie gardée sur l'appareil, à corriger ou à compléter. */
  kept?: OfflineDraft | undefined;
  categories: ExpenseCategory[];
  currencies: Currency[];
  trips: TripOption[];
}

const isMethod = (value: string | undefined): value is AllocationMethod =>
  ALLOCATION_METHODS.some((method) => method === value);

/** Premier message d'une erreur portant sur une valeur composée. */
const messageIn = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('message' in error && typeof error.message === 'string') return error.message;
  return Object.values(error).map(messageIn).find(Boolean);
};

function Form({ expense, purchase, prepared, kept, categories, currencies, trips }: FormProps) {
  const { t } = useI18n();
  const option = useOptionBuilders();
  const navigate = useNavigate();
  const can = usePermissions();
  const names = useReferenceNames();
  const [params] = useSearchParams();
  const { amount: money, rate: rateText } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { save } = useMutations('expenses');
  const createOrKeep = useCreateOrKeep('expense', kept);
  const { isOnline } = usePWA();
  const finishDraft = useFinishDraft();
  const draft = prepared?.draft;
  const today = todayIn(currentWorkspace?.timezone);
  const trip =
    expense?.trip_id ?? purchase?.trip_id ?? draft?.trip.match?.id ?? params.get('trip_id') ?? '';
  const attached = Boolean(expense?.trip_id ?? expense?.purchase_id);

  const required = z.string().min(1, t('validation.required'));
  const schema = z.object({
    expense_category_id: required,
    expense_date: required,
    amount: positiveNumber(t),
    currency_id: required,
    exchange_rate: optionalNumber(t),
    vendor: optionalText(t, 191),
    vendor_invoice_number: optionalText(t, 100),
    trip_id: z.string(),
    purchase_id: z.string(),
    /** Vide tant que la méthode proposée convient. */
    allocation_type: z.string(),
    parts: z.record(z.string(), z.string()),
    is_estimated: z.boolean(),
    code: optionalText(t, 50),
    notes: optionalText(t, 5000),
  });
  const { register, watch, setValue, clearErrors, submit, formError, formState } = useApiForm(
    schema,
    (kept?.values as z.infer<typeof schema> | undefined) ?? {
      expense_category_id: expense?.expense_category_id ?? draft?.expense_category_id ?? '',
      expense_date: expense?.expense_date ?? draft?.expense_date ?? today,
      amount: trimDecimal(expense?.amount ?? draft?.amount ?? null),
      currency_id:
        expense?.currency_id ??
        draft?.currency_id ??
        purchase?.currency_id ??
        trips.find(({ id }) => id === trip)?.currency_id ??
        currencies.find(({ is_base }) => is_base)?.id ??
        '',
      exchange_rate: draft?.exchange_rate ?? '',
      vendor: expense?.vendor ?? draft?.vendor ?? '',
      vendor_invoice_number: expense?.vendor_invoice_number ?? draft?.vendor_invoice_number ?? '',
      trip_id: trip,
      purchase_id: expense?.purchase_id ?? purchase?.id ?? '',
      allocation_type: attached ? (expense?.allocation_type ?? '') : '',
      parts: Object.fromEntries(
        Object.entries(expense?.manual_parts ?? {}).map(([id, part]) => [id, trimDecimal(part)])
      ),
      is_estimated: expense?.is_estimated ?? false,
      code: expense?.code ?? '',
      notes: expense?.notes ?? '',
    }
  );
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
    date: values.expense_date,
    tripId: values.trip_id,
    typed: values.exchange_rate,
    saved: expense,
  });
  const amount = parseDecimal(values.amount);

  const canSeePurchases = can('view_purchases');
  const purchases = usePage('purchases', { trip_id: values.trip_id || undefined, per_page: 100 });
  const selectable: Pick<Purchase, 'id' | 'code' | 'trip_id' | 'supplier'>[] = (
    purchases.data?.items ?? []
  ).filter(({ id, status }) => status !== 'cancelled' || id === expense?.purchase_id);

  // Méthode habituelle de la catégorie, sauf si les fiches des produits ne la permettent pas
  const scope = { trip_id: values.trip_id, purchase_id: values.purchase_id };
  const usual = categories.find(({ id }) => id === values.expense_category_id)?.allocation_type;
  const usualMethod = isMethod(usual) ? usual : 'proportional_value';
  const probe = useAllocationPreview(scope, usualMethod);
  const method = isMethod(values.allocation_type)
    ? values.allocation_type
    : probe.data?.issue?.startsWith('missing')
      ? 'proportional_value'
      : usualMethod;
  // Aperçu pas encore reçu : le serveur retient alors la même méthode que celle qui sera proposée ici
  const undecided = !isMethod(values.allocation_type) && !probe.data;
  const canAllocate =
    can('allocate_expenses') && (scope.trip_id !== '' || scope.purchase_id !== '');
  const approves = can('approve_expenses');

  const onSubmit = submit(async (input) => {
    const payload = {
      ...(input.code.trim() && { code: input.code.trim() }),
      expense_category_id: input.expense_category_id,
      expense_date: input.expense_date,
      amount: decimalOrNull(input.amount),
      currency_id: input.currency_id,
      exchange_rate: foreign ? decimalOrNull(input.exchange_rate) : null,
      vendor: textOrNull(input.vendor),
      vendor_invoice_number: textOrNull(input.vendor_invoice_number),
      trip_id: textOrNull(input.trip_id),
      purchase_id: textOrNull(input.purchase_id),
      is_estimated: input.is_estimated,
      notes: textOrNull(input.notes),
      ...(canAllocate && !undecided && allocationPayload({ method, parts: input.parts })),
    };
    const category = categories.find(({ id }) => id === input.expense_category_id);
    const saved = expense
      ? await save(expense.id, payload)
      : await createOrKeep({
          title: [category && names.expenseCategory(category), input.vendor.trim()]
            .filter(Boolean)
            .join(' · '),
          date: input.expense_date,
          amount: decimalOrNull(input.amount),
          currency: code,
          payload,
          values: input,
          products: [],
          files: prepared?.files ?? kept?.files ?? [],
        });
    if (!saved) return;
    toast.success(t(saved.status === 'submitted' ? 'expense.sent' : 'common.saved'));
    if (prepared && !(await finishDraft(prepared, saved.id)))
      toast.error(t('assistant.notAttached'), { duration: 10_000 });
    void navigate(`/expenses/${saved.id}`, { replace: true });
  });

  const back = expense
    ? { to: `/expenses/${expense.id}`, label: expense.code }
    : purchase
      ? { to: `/purchases/${purchase.id}`, label: purchase.code }
      : { to: '/expenses', label: t('module.expenses') };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={expense ? t('common.editItem', { name: expense.code }) : t('expense.new')}
        back={back}
      />
      {!approves && (
        <Alert tone="info">
          {t(expense?.status === 'approved' ? 'expense.backToPending' : 'expense.needsApproval')}
        </Alert>
      )}
      <PreparedPanel prepared={prepared} />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <section
          aria-labelledby="expense-info"
          className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
        >
          <h2 id="expense-info" className="font-semibold sm:col-span-2">
            {t('expense.info')}
          </h2>
          <ComboboxField
            label={t('expense.category')}
            error={errors.expense_category_id?.message}
            options={[
              { value: '', label: t('common.choose') },
              ...categories
                .filter(({ id, is_active }) => is_active || id === expense?.expense_category_id)
                .map(option.expenseCategory),
            ]}
            {...register('expense_category_id')}
          />
          <DateField
            label={t('expense.date')}
            max={today}
            error={errors.expense_date?.message}
            {...register('expense_date')}
          />
          <DecimalField
            label={t('expense.amount')}
            error={errors.amount?.message}
            {...register('amount')}
          />
          <CurrencySelect
            current={expense?.currency_id}
            error={errors.currency_id?.message}
            {...register('currency_id')}
          />
          {foreign && (
            <DecimalField
              label={t('purchase.rate', { currency: code })}
              hint={
                known
                  ? t(isRateKept ? 'expense.rateKept' : 'purchase.rateKnown', {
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
          {foreign && (
            <p role="status" className="self-end pb-2 text-end sm:text-start">
              {amount && rate && (
                <>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                    {t('expense.inDzd')}
                  </span>
                  <bdi className="text-xl font-semibold tabular-nums">
                    {money(multiply(amount, rate))}
                  </bdi>
                </>
              )}
            </p>
          )}
          <Field
            label={t('expense.vendor')}
            hint={t('expense.vendorHint')}
            error={errors.vendor?.message}
            {...register('vendor')}
          />
          <Field
            label={t('expense.receiptNumber')}
            dir="ltr"
            error={errors.vendor_invoice_number?.message}
            {...register('vendor_invoice_number')}
          />
          <div className="sm:col-span-2">
            <CheckboxField label={t('expense.isEstimated')} {...register('is_estimated')} />
          </div>
        </section>

        <section aria-labelledby="expense-allocation" className="card space-y-5 p-5 sm:p-6">
          <div>
            <h2 id="expense-allocation" className="font-semibold">
              {t('expense.allocation')}
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('expense.allocationHint')}
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <TripSelect
                current={expense?.trip_id}
                error={errors.trip_id?.message}
                {...register('trip_id', {
                  // Un achat d'un autre voyage ne peut pas rester choisi
                  onChange: () => setValue('purchase_id', ''),
                })}
              />
              <HeardName
                heard={draft?.trip.heard}
                isChosen={values.trip_id !== ''}
                candidates={draft?.trip.candidates ?? []}
                onPick={(id) => {
                  setValue('trip_id', id);
                  setValue('purchase_id', '');
                }}
              />
            </div>
            {canSeePurchases && (isOnline || purchases.data) && (
              <ComboboxField
                label={t('expense.purchase')}
                error={errors.purchase_id?.message}
                source={purchases}
                options={[
                  {
                    value: '',
                    label: t(values.trip_id ? 'expense.wholeTrip' : 'expense.noPurchase'),
                  },
                  ...selectable.map(({ id, code: purchaseCode, supplier }) => ({
                    value: id,
                    label: supplier.name,
                    hint: purchaseCode,
                  })),
                ]}
                {...register('purchase_id', {
                  onChange: (event: ControlEvent) => {
                    const picked = selectable.find(({ id }) => id === event.target.value);
                    if (picked) setValue('trip_id', picked.trip_id ?? '');
                  },
                })}
              />
            )}
          </div>
          {canAllocate && !isOnline ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('offline.allocation')}
            </p>
          ) : canAllocate ? (
            <AllocationFields
              scope={scope}
              amount={amount}
              currency={code || 'DZD'}
              value={{ method, parts: values.parts }}
              onChange={(next) => {
                clearErrors(['allocation_type', 'parts']);
                if (next.method !== method) setValue('allocation_type', next.method);
                setValue('parts', next.parts);
              }}
              error={errors.allocation_type?.message ?? messageIn(errors.parts)}
            />
          ) : (
            !values.trip_id &&
            !values.purchase_id && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('expense.overhead')}
              </p>
            )
          )}
        </section>

        <section className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
          <TextareaField
            label={t('common.notes')}
            className="sm:col-span-2"
            error={errors.notes?.message}
            {...register('notes')}
          />
          <Field
            label={t('common.code')}
            hint={expense ? undefined : t('common.codeHint')}
            dir="ltr"
            error={errors.code?.message}
            {...register('code')}
          />
        </section>

        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={isSubmitting}>
            {t(approves ? 'common.save' : 'expense.send')}
          </Button>
          <Button asChild variant="ghost">
            <Link to={back.to}>{t('common.cancel')}</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
