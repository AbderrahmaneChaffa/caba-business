import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { storeApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DetailSection } from '../../shared/components/Details';
import { DecimalField, Field } from '../../shared/components/Field';
import { ComboboxField, SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useWarehouses } from '../../shared/hooks/useStock';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { StoreState } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalEmail,
  optionalNumber,
  optionalText,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';
import { plainText } from '../../shared/utils/plainText';
import { useStoreActions } from './useStore';

const TEXTS = [
  'headline',
  'description',
  'phone',
  'whatsapp',
  'email',
  'commune',
  'address',
  'legal_name',
  'registry_number',
  'tax_number',
  'delivery_note',
  'pickup_note',
] as const;

/** « Belkacem Import » → « belkacem-import ». Un nom arabe ne donne rien : l'adresse est à écrire. */
const toSlug = (name: string) =>
  plainText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

const PHONE = /^[0-9 +().-]{9,30}$/;

const toValues = ({ store, suggestion }: StoreState) => ({
  name: store?.name ?? suggestion?.name ?? '',
  slug: store?.slug ?? toSlug(suggestion?.name ?? ''),
  ...(Object.fromEntries(
    TEXTS.map((field) => [
      field,
      store?.[field] ?? (suggestion as Record<string, string | null> | null)?.[field] ?? '',
    ])
  ) as Record<(typeof TEXTS)[number], string>),
  wilaya: store?.wilaya ? String(store.wilaya) : '',
  warehouse_id: store?.warehouse_id ?? '',
  delivery_enabled: store?.delivery_enabled ?? true,
  free_delivery_from: trimDecimal(store?.free_delivery_from ?? null),
  pickup_enabled: store?.pickup_enabled ?? false,
});

/** Réglages de la boutique. Le même formulaire la crée et la modifie. */
export function StoreForm({ state }: { state: StoreState }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useMarketNames();
  const warehouses = useWarehouses(can('view_inventory', 'manage_warehouses'));
  const { write } = useStoreActions();
  const { store } = state;
  const isLocked = store?.opened_at != null;

  const phone = z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE.test(value), t('store.phoneInvalid'));
  const schema = z.object({
    name: requiredText(t, 80),
    slug: z
      .string()
      .trim()
      .min(3, t('validation.minLength', { count: 3 }))
      .max(60, t('validation.max'))
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, t('store.slugInvalid')),
    headline: optionalText(t, 140),
    description: optionalText(t, 3000),
    phone,
    whatsapp: phone,
    email: optionalEmail(t),
    wilaya: z.string(),
    commune: optionalText(t, 80),
    address: optionalText(t, 255),
    legal_name: optionalText(t),
    registry_number: optionalText(t, 60),
    tax_number: optionalText(t, 60),
    warehouse_id: z.string(),
    delivery_enabled: z.boolean(),
    delivery_note: optionalText(t, 500),
    free_delivery_from: optionalNumber(t),
    pickup_enabled: z.boolean(),
    pickup_note: optionalText(t, 500),
  });
  const { register, submit, watch, setValue, formError, formState, reset } = useApiForm(
    schema,
    toValues(state)
  );
  const { errors, isSubmitting, dirtyFields } = formState;
  const [name, delivers, picksUp] = watch(['name', 'delivery_enabled', 'pickup_enabled']);

  // L'adresse suit le nom tant que la boutique n'existe pas et qu'on ne l'a pas écrite soi-même
  const follows = !store && !dirtyFields.slug;
  useEffect(() => {
    if (follows) setValue('slug', toSlug(name));
  }, [follows, name, setValue]);

  const onSubmit = submit(async (values) => {
    const saved = await write((id) =>
      storeApi.save(id, {
        ...values,
        ...Object.fromEntries(TEXTS.map((field) => [field, textOrNull(values[field])])),
        wilaya: values.wilaya ? Number(values.wilaya) : null,
        warehouse_id: textOrNull(values.warehouse_id),
        free_delivery_from: decimalOrNull(values.free_delivery_from),
      })
    );
    reset(toValues(saved));
    toast.success(t('common.saved'));
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
      <DetailSection id="store-identity" title={t('store.identity')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('store.name')} error={errors.name?.message} {...register('name')} />
          <Field
            label={t('store.slug')}
            hint={t(isLocked ? 'store.slugLocked' : 'store.slugHint')}
            dir="ltr"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={isLocked}
            error={errors.slug?.message}
            {...register('slug')}
          />
          <Field
            label={t('store.headline')}
            hint={t('store.headlineHint')}
            className="sm:col-span-2"
            error={errors.headline?.message}
            {...register('headline')}
          />
          <TextareaField
            label={t('store.about')}
            className="sm:col-span-2"
            rows={5}
            error={errors.description?.message}
            {...register('description')}
          />
        </div>
      </DetailSection>

      <DetailSection id="store-contact" title={t('store.contact')}>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('store.contactHint')}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t('common.phone')}
            type="tel"
            dir="ltr"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Field
            label={t('store.whatsapp')}
            type="tel"
            dir="ltr"
            error={errors.whatsapp?.message}
            {...register('whatsapp')}
          />
          <Field
            label={t('store.email')}
            type="email"
            dir="ltr"
            className="sm:col-span-2"
            error={errors.email?.message}
            {...register('email')}
          />
          <ComboboxField
            label={t('store.wilaya')}
            error={errors.wilaya?.message}
            source={names.source}
            options={[{ value: '', label: t('common.choose') }, ...names.wilayaOptions]}
            {...register('wilaya')}
          />
          <Field
            label={t('store.commune')}
            error={errors.commune?.message}
            {...register('commune')}
          />
          <Field
            label={t('common.address')}
            className="sm:col-span-2"
            error={errors.address?.message}
            {...register('address')}
          />
        </div>
      </DetailSection>

      <DetailSection id="store-orders" title={t('store.fulfilment')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-4">
            <CheckboxField label={t('store.delivers')} {...register('delivery_enabled')} />
            {delivers && (
              <>
                <DecimalField
                  label={t('store.freeFrom')}
                  hint={t('store.freeFromHint')}
                  error={errors.free_delivery_from?.message}
                  {...register('free_delivery_from')}
                />
                <TextareaField
                  label={t('store.deliveryNote')}
                  hint={t('store.deliveryNoteHint')}
                  error={errors.delivery_note?.message}
                  {...register('delivery_note')}
                />
              </>
            )}
          </div>
          <div className="space-y-4">
            <CheckboxField label={t('store.picksUp')} {...register('pickup_enabled')} />
            {picksUp && (
              <TextareaField
                label={t('store.pickupNote')}
                hint={t('store.pickupNoteHint')}
                error={errors.pickup_note?.message}
                {...register('pickup_note')}
              />
            )}
          </div>
          {warehouses.data && warehouses.data.length > 1 && (
            <SelectField
              label={t('store.warehouse')}
              hint={t('store.warehouseHint')}
              error={errors.warehouse_id?.message}
              options={[
                { value: '', label: t('store.warehouseDefault') },
                ...warehouses.data
                  .filter(({ id, is_active }) => is_active || id === store?.warehouse_id)
                  .map(({ id, name: label }) => ({ value: id, label })),
              ]}
              {...register('warehouse_id')}
            />
          )}
        </div>
      </DetailSection>

      <DetailSection id="store-legal" title={t('store.legal')}>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('store.legalHint')}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t('store.legalName')}
            className="sm:col-span-2"
            error={errors.legal_name?.message}
            {...register('legal_name')}
          />
          <Field
            label={t('store.registry')}
            dir="ltr"
            error={errors.registry_number?.message}
            {...register('registry_number')}
          />
          <Field
            label={t('store.taxNumber')}
            dir="ltr"
            error={errors.tax_number?.message}
            {...register('tax_number')}
          />
        </div>
      </DetailSection>

      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={isSubmitting}>
        {t(store ? 'common.save' : 'store.createConfirm')}
      </Button>
    </form>
  );
}
