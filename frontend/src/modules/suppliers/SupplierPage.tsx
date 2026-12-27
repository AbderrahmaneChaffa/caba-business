import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { CountrySelect } from '../../shared/components/CountrySelect';
import { DeleteButton } from '../../shared/components/DeleteButton';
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
import type { Supplier } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalEmail,
  optionalNumber,
  optionalText,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';

const EMPTY_CONTACT = {
  id: '',
  name: '',
  position: '',
  phone: '',
  whatsapp: '',
  email: '',
  is_primary: false,
};

const toValues = (supplier?: Supplier) => ({
  name: supplier?.name ?? '',
  code: supplier?.code ?? '',
  trade_name: supplier?.trade_name ?? '',
  country: supplier?.country ?? '',
  city: supplier?.city ?? '',
  address: supplier?.address ?? '',
  phone: supplier?.phone ?? '',
  email: supplier?.email ?? '',
  website: supplier?.website ?? '',
  tax_id: supplier?.tax_id ?? '',
  payment_terms: supplier?.payment_terms ?? '',
  preferred_currency_id: supplier?.preferred_currency_id ?? '',
  credit_limit: trimDecimal(supplier?.credit_limit ?? null),
  notes: supplier?.notes ?? '',
  is_active: supplier?.is_active ?? true,
  contacts: (supplier?.contacts ?? []).map((contact) => ({
    id: contact.id,
    name: contact.name,
    position: contact.position ?? '',
    phone: contact.phone ?? '',
    whatsapp: contact.whatsapp ?? '',
    email: contact.email ?? '',
    is_primary: contact.is_primary,
  })),
});

export function SupplierPage() {
  const { id } = useParams();
  const { t } = useI18n();
  const can = usePermissions();
  const query = useItem('suppliers', id);
  usePageTitle('module.suppliers');

  if (id) {
    return (
      <QueryView query={query}>
        {(supplier) => <SupplierForm key={supplier.id} supplier={supplier} />}
      </QueryView>
    );
  }
  return can('create_suppliers') ? (
    <SupplierForm />
  ) : (
    <Alert tone="warning">{t('error.accessDenied')}</Alert>
  );
}

function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const names = useReferenceNames();
  const currencies = useAll('currencies');
  const { save, remove } = useMutations('suppliers');
  const readOnly = supplier !== undefined && !can('edit_suppliers');

  const schema = z.object({
    name: requiredText(t),
    code: optionalText(t, 50),
    trade_name: optionalText(t),
    country: z.string(),
    city: optionalText(t, 100),
    address: optionalText(t, 1000),
    phone: optionalText(t, 50),
    email: optionalEmail(t),
    website: z.union([
      z.literal(''),
      z
        .string()
        .trim()
        .regex(/^https?:\/\/\S+$/, t('validation.website')),
    ]),
    tax_id: optionalText(t, 100),
    payment_terms: optionalText(t),
    preferred_currency_id: z.string(),
    credit_limit: optionalNumber(t),
    notes: optionalText(t, 5000),
    is_active: z.boolean(),
    contacts: z.array(
      z.object({
        id: z.string(),
        name: requiredText(t),
        position: optionalText(t, 100),
        phone: optionalText(t, 50),
        whatsapp: optionalText(t, 50),
        email: optionalEmail(t),
        is_primary: z.boolean(),
      })
    ),
  });
  const { register, control, submit, reset, setValue, watch, formError, formState } = useApiForm(
    schema,
    toValues(supplier)
  );
  const { errors, isSubmitting } = formState;
  const contacts = useFieldArray({ control, name: 'contacts', keyName: 'key' });
  const primary = watch('contacts').map((contact) => contact.is_primary);

  const onSubmit = submit(async (values) => {
    const saved = await save(supplier?.id, {
      ...values,
      code: textOrNull(values.code),
      trade_name: textOrNull(values.trade_name),
      country: textOrNull(values.country),
      city: textOrNull(values.city),
      address: textOrNull(values.address),
      phone: textOrNull(values.phone),
      email: textOrNull(values.email),
      website: textOrNull(values.website),
      tax_id: textOrNull(values.tax_id),
      payment_terms: textOrNull(values.payment_terms),
      preferred_currency_id: textOrNull(values.preferred_currency_id),
      credit_limit: decimalOrNull(values.credit_limit),
      notes: textOrNull(values.notes),
      contacts: values.contacts.map((contact) => ({
        id: textOrNull(contact.id),
        name: contact.name,
        position: textOrNull(contact.position),
        phone: textOrNull(contact.phone),
        whatsapp: textOrNull(contact.whatsapp),
        email: textOrNull(contact.email),
        is_primary: contact.is_primary,
      })),
    });
    toast.success(t('common.saved'));
    if (supplier) reset(toValues(saved));
    else void navigate(`/suppliers/${saved.id}`, { replace: true });
  });

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={supplier?.name ?? t('supplier.new')}
        subtitle={
          supplier && (
            <>
              <bdi>{supplier.code}</bdi>
              {supplier.website && (
                <>
                  {' · '}
                  <a
                    href={supplier.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    {t('supplier.openWebsite')}
                  </a>
                </>
              )}
            </>
          )
        }
        back={{ to: '/suppliers', label: t('module.suppliers') }}
        actions={
          supplier &&
          can('delete_suppliers') && (
            <DeleteButton
              name={supplier.name}
              onDelete={async () => {
                if (await remove(supplier.id)) void navigate('/suppliers', { replace: true });
              }}
            />
          )
        }
      />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <fieldset disabled={readOnly} className="space-y-6">
          <section
            aria-labelledby="supplier-info"
            className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
          >
            <h2 id="supplier-info" className="font-semibold sm:col-span-2">
              {t('supplier.info')}
            </h2>
            <Field
              label={t('common.name')}
              error={errors.name?.message}
              className="sm:col-span-2"
              {...register('name')}
            />
            <Field
              label={t('supplier.tradeName')}
              error={errors.trade_name?.message}
              {...register('trade_name')}
            />
            <Field
              label={t('common.code')}
              hint={t('common.codeHint')}
              dir="ltr"
              error={errors.code?.message}
              {...register('code')}
            />
            <CountrySelect
              label={t('common.country')}
              error={errors.country?.message}
              {...register('country')}
            />
            <Field label={t('common.city')} error={errors.city?.message} {...register('city')} />
            <Field
              label={t('common.address')}
              error={errors.address?.message}
              className="sm:col-span-2"
              {...register('address')}
            />
            <Field
              label={t('common.phone')}
              type="tel"
              dir="ltr"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Field
              label={t('auth.email')}
              type="email"
              dir="ltr"
              error={errors.email?.message}
              {...register('email')}
            />
            <Field
              label={t('supplier.website')}
              type="url"
              dir="ltr"
              placeholder="https://"
              error={errors.website?.message}
              {...register('website')}
            />
            <Field
              label={t('supplier.taxId')}
              dir="ltr"
              error={errors.tax_id?.message}
              {...register('tax_id')}
            />
          </section>

          <section
            aria-labelledby="supplier-terms"
            className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
          >
            <h2 id="supplier-terms" className="font-semibold sm:col-span-2">
              {t('supplier.terms')}
            </h2>
            <SelectField
              label={t('common.currency')}
              // La liste arrive après le formulaire : sans clé, la valeur initiale serait perdue
              key={currencies.data ? 'ready' : 'loading'}
              error={errors.preferred_currency_id?.message}
              {...register('preferred_currency_id')}
            >
              <option value="">{t('common.notSpecified')}</option>
              {currencies.data
                ?.filter(({ id, is_active }) => is_active || id === supplier?.preferred_currency_id)
                .map((currency) => (
                  <option key={currency.id} value={currency.id}>
                    {currency.code} · {names.currency(currency)}
                  </option>
                ))}
            </SelectField>
            <DecimalField
              label={t('supplier.creditLimit')}
              hint={t('supplier.creditLimitHint')}
              error={errors.credit_limit?.message}
              {...register('credit_limit')}
            />
            <Field
              label={t('supplier.paymentTerms')}
              placeholder={t('supplier.paymentTermsExample')}
              error={errors.payment_terms?.message}
              className="sm:col-span-2"
              {...register('payment_terms')}
            />
            <TextareaField
              label={t('common.notes')}
              error={errors.notes?.message}
              className="sm:col-span-2"
              {...register('notes')}
            />
          </section>

          <section aria-labelledby="supplier-contacts" className="card space-y-5 p-5 sm:p-6">
            <h2 id="supplier-contacts" className="font-semibold">
              {t('supplier.contacts')}
            </h2>
            {contacts.fields.length === 0 && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('supplier.noContact')}
              </p>
            )}
            <ul className="space-y-5">
              {contacts.fields.map((field, index) => {
                const error = errors.contacts?.[index];
                return (
                  <li
                    key={field.key}
                    className="grid gap-4 border-t border-neutral-200 pt-5 first:border-0 first:pt-0 dark:border-neutral-700 sm:grid-cols-2"
                  >
                    <Field
                      label={t('supplier.contactName')}
                      error={error?.name?.message}
                      {...register(`contacts.${index}.name`)}
                    />
                    <Field
                      label={t('supplier.position')}
                      error={error?.position?.message}
                      {...register(`contacts.${index}.position`)}
                    />
                    <Field
                      label={t('common.phone')}
                      type="tel"
                      dir="ltr"
                      error={error?.phone?.message}
                      {...register(`contacts.${index}.phone`)}
                    />
                    <Field
                      label="WhatsApp"
                      type="tel"
                      dir="ltr"
                      error={error?.whatsapp?.message}
                      {...register(`contacts.${index}.whatsapp`)}
                    />
                    <Field
                      label={t('auth.email')}
                      type="email"
                      dir="ltr"
                      error={error?.email?.message}
                      {...register(`contacts.${index}.email`)}
                    />
                    <div className="flex items-end justify-between gap-3">
                      <CheckboxField
                        type="radio"
                        name="primary-contact"
                        label={t('supplier.primaryContact')}
                        checked={primary[index] ?? false}
                        onChange={() =>
                          primary.forEach((_, other) =>
                            setValue(`contacts.${other}.is_primary`, other === index, {
                              shouldDirty: true,
                            })
                          )
                        }
                      />
                      {!readOnly && (
                        <Button variant="ghost" onClick={() => contacts.remove(index)}>
                          <X className="h-4 w-4" aria-hidden="true" />
                          {t('common.remove')}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {!readOnly && (
              <Button
                variant="outline"
                onClick={() =>
                  contacts.append({ ...EMPTY_CONTACT, is_primary: contacts.fields.length === 0 })
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('supplier.addContact')}
              </Button>
            )}
          </section>

          <CheckboxField label={t('supplier.active')} {...register('is_active')} />
        </fieldset>
        {formError && <Alert tone="error">{formError}</Alert>}
        {!readOnly && (
          <Button type="submit" loading={isSubmitting}>
            {t('common.save')}
          </Button>
        )}
      </form>
    </div>
  );
}
