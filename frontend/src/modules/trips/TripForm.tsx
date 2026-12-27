import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CountrySelect } from '../../shared/components/CountrySelect';
import { CurrencyOptions } from '../../shared/components/CurrencyOptions';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useItem, useMutations } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Trip } from '../../shared/types';
import { isZero, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';

/** Création (sans identifiant) ou modification d'un voyage. */
export function TripForm() {
  const { id } = useParams();
  const { t } = useI18n();
  const can = usePermissions();
  const query = useItem('trips', id);
  usePageTitle('module.trips');

  if (!can(id ? 'edit_trips' : 'create_trips'))
    return <Alert tone="warning">{t('error.accessDenied')}</Alert>;

  return id ? (
    <QueryView query={query}>{(trip) => <Form key={trip.id} trip={trip} />}</QueryView>
  ) : (
    <Form />
  );
}

const toValues = (trip?: Trip) => ({
  name: trip?.name ?? '',
  code: trip?.code ?? '',
  destination_country: trip?.destination_country ?? '',
  destination_city: trip?.destination_city ?? '',
  departure_city: trip?.departure_city ?? '',
  departure_date: trip?.departure_date ?? '',
  return_date: trip?.return_date ?? '',
  currency_id: trip?.currency_id ?? '',
  budget_amount: trip && !isZero(trip.budget_amount) ? trimDecimal(trip.budget_amount) : '',
  notes: trip?.notes ?? '',
  budgets: (trip?.budgets ?? []).map((line) => ({
    expense_category_id: line.expense_category_id,
    budgeted_amount: trimDecimal(line.budgeted_amount),
  })),
});

function Form({ trip }: { trip?: Trip }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const names = useReferenceNames();
  const currencies = useAll('currencies');
  const categories = useAll('expenseCategories');
  const { save } = useMutations('trips');

  const required = z.string().min(1, t('validation.required'));
  const schema = z.object({
    name: requiredText(t),
    code: optionalText(t, 50),
    destination_country: required,
    destination_city: optionalText(t, 100),
    departure_city: optionalText(t, 100),
    departure_date: z.string(),
    return_date: z.string(),
    currency_id: required,
    budget_amount: optionalNumber(t),
    notes: optionalText(t, 5000),
    budgets: z.array(
      z.object({ expense_category_id: required, budgeted_amount: positiveNumber(t) })
    ),
  });
  const { register, control, submit, formError, formState } = useApiForm(schema, toValues(trip));
  const { errors, isSubmitting } = formState;
  const budgets = useFieldArray({ control, name: 'budgets', keyName: 'key' });

  const onSubmit = submit(async (values) => {
    const saved = await save(trip?.id, {
      ...values,
      code: textOrNull(values.code),
      destination_city: textOrNull(values.destination_city),
      departure_city: textOrNull(values.departure_city),
      departure_date: textOrNull(values.departure_date),
      return_date: textOrNull(values.return_date),
      budget_amount: decimalOrNull(values.budget_amount) ?? '0',
      notes: textOrNull(values.notes),
      budgets: values.budgets.map((line) => ({
        ...line,
        budgeted_amount: decimalOrNull(line.budgeted_amount),
      })),
    });
    toast.success(t('common.saved'));
    void navigate(`/trips/${saved.id}`, { replace: true });
  });

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={trip ? t('common.editItem', { name: trip.name }) : t('trip.new')}
        back={
          trip
            ? { to: `/trips/${trip.id}`, label: trip.name }
            : { to: '/trips', label: t('module.trips') }
        }
      />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <section aria-labelledby="trip-info" className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
          <h2 id="trip-info" className="font-semibold sm:col-span-2">
            {t('trip.info')}
          </h2>
          <Field
            label={t('common.name')}
            error={errors.name?.message}
            className="sm:col-span-2"
            {...register('name')}
          />
          <CountrySelect
            label={t('common.country')}
            error={errors.destination_country?.message}
            {...register('destination_country')}
          />
          <Field
            label={t('common.city')}
            error={errors.destination_city?.message}
            {...register('destination_city')}
          />
          <Field
            label={t('trip.departureDate')}
            type="date"
            error={errors.departure_date?.message}
            {...register('departure_date')}
          />
          <Field
            label={t('trip.returnDate')}
            type="date"
            error={errors.return_date?.message}
            {...register('return_date')}
          />
          <SelectField
            label={t('trip.currency')}
            hint={t('trip.currencyHint')}
            key={currencies.data ? 'ready' : 'loading'}
            error={errors.currency_id?.message}
            {...register('currency_id')}
          >
            <CurrencyOptions current={trip?.currency_id} />
          </SelectField>
          <Field
            label={t('trip.departureCity')}
            error={errors.departure_city?.message}
            {...register('departure_city')}
          />
          <Field
            label={t('common.code')}
            hint={t('common.codeHint')}
            dir="ltr"
            error={errors.code?.message}
            {...register('code')}
          />
          <TextareaField
            label={t('common.notes')}
            error={errors.notes?.message}
            className="sm:col-span-2"
            {...register('notes')}
          />
        </section>

        <section aria-labelledby="trip-budget" className="card space-y-5 p-5 sm:p-6">
          <h2 id="trip-budget" className="font-semibold">
            {t('trip.budget')}
          </h2>
          <DecimalField
            label={t('trip.budgetTotal')}
            hint={t('trip.budgetHint')}
            className="sm:max-w-xs"
            error={errors.budget_amount?.message}
            {...register('budget_amount')}
          />
          <h3 className="text-sm font-medium">{t('trip.budgetLines')}</h3>
          {budgets.fields.length > 0 && (
            <ul className="space-y-4">
              {budgets.fields.map((field, index) => (
                <li
                  key={field.key}
                  className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[1.4fr_1fr_auto]"
                >
                  <SelectField
                    label={t('trip.budgetCategory')}
                    key={categories.data ? 'ready' : 'loading'}
                    className="col-span-2 sm:col-span-1"
                    error={errors.budgets?.[index]?.expense_category_id?.message}
                    {...register(`budgets.${index}.expense_category_id`)}
                  >
                    <option value="">{t('common.choose')}</option>
                    {categories.data
                      ?.filter(({ id, is_active }) => is_active || id === field.expense_category_id)
                      .map((category) => (
                        <option key={category.id} value={category.id}>
                          {names.expenseCategory(category)}
                        </option>
                      ))}
                  </SelectField>
                  <DecimalField
                    label={t('trip.budgetLine')}
                    error={errors.budgets?.[index]?.budgeted_amount?.message}
                    {...register(`budgets.${index}.budgeted_amount`)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-7"
                    aria-label={t('trip.removeBudgetLine', { number: index + 1 })}
                    onClick={() => budgets.remove(index)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            onClick={() => budgets.append({ expense_category_id: '', budgeted_amount: '' })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('trip.addBudgetLine')}
          </Button>
        </section>

        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={isSubmitting}>
            {t('common.save')}
          </Button>
          <Button asChild variant="outline">
            <Link to={trip ? `/trips/${trip.id}` : '/trips'}>{t('common.cancel')}</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
