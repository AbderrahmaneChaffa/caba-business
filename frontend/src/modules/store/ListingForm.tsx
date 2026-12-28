import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import { listingsApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DateField } from '../../shared/components/DateField';
import { DetailSection } from '../../shared/components/Details';
import { DecimalField, Field } from '../../shared/components/Field';
import { ComboboxField, SelectField, TextareaField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ListedProduct, ListingDetails } from '../../shared/types';
import { isNegative, parseDecimal, subtract, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  positiveNumber,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';
import { ListingCost } from './ListingCost';
import { ProductPhotos } from './ProductPhotos';
import { useListingActions } from './useStore';

const quantity = (value: number | null) => (value === null ? '' : String(value));
const isLower = (promo: string, price: string) => {
  const [a, b] = [parseDecimal(promo), parseDecimal(price)];
  return a === null || b === null || isNegative(subtract(a, b));
};

const toValues = (product: ListedProduct, listing?: ListingDetails) => ({
  title: listing?.title ?? product.name,
  market_category_id: listing?.market_category_id ?? '',
  description: listing?.description ?? '',
  details: listing?.details ?? [],
  unit_id: listing?.unit_id ?? product.sale_unit_id ?? product.base_unit.id,
  price: trimDecimal(listing?.price ?? null),
  promo_price: trimDecimal(listing?.promo_price ?? null),
  promo_from: listing?.promo_from?.slice(0, 10) ?? '',
  promo_until: listing?.promo_until?.slice(0, 10) ?? '',
  quantity_left: quantity(listing?.quantity_left ?? null),
  variants: product.variants
    .filter(({ is_active }) => is_active)
    .map(({ id, name }) => {
      const saved = listing?.variants.find(({ variant_id }) => variant_id === id);
      return {
        variant_id: id,
        name,
        // Première saisie : tout est proposé, on décoche ce qu'on ne vend pas en ligne
        is_active: saved?.is_active ?? !listing,
        price: trimDecimal(saved?.price ?? null),
        promo_price: trimDecimal(saved?.promo_price ?? null),
        quantity_left: quantity(saved?.quantity_left ?? null),
      };
    }),
});

/** Ce que le public lira d'un produit du catalogue. Le stock et le coût restent dans la fiche du produit. */
export function ListingForm({
  product,
  listing,
}: {
  product: ListedProduct;
  listing?: ListingDetails;
}) {
  const { t, formatNumber } = useI18n();
  const { quantity: number } = useAmounts();
  const navigate = useNavigate();
  const can = usePermissions();
  const names = useMarketNames();
  const references = useReferenceNames();
  const act = useListingActions();
  const isRemoved = listing?.status === 'removed';

  const whole = z
    .string()
    .refine(
      (value) => /^\d{0,7}$/.test(value.trim()) && Number(value) <= 1_000_000,
      t('listing.wholeNumber')
    );
  const lower = { path: ['promo_price'], message: t('listing.promoNotLower') };
  const schema = z
    .object({
      title: requiredText(t, 140).refine(
        (value) => value.length >= 3,
        t('validation.minLength', { count: 3 })
      ),
      market_category_id: z.string(),
      description: optionalText(t, 5000),
      details: z.array(z.object({ label: requiredText(t, 60), value: requiredText(t, 160) })),
      unit_id: z.string(),
      price: positiveNumber(t, 2),
      promo_price: optionalNumber(t),
      promo_from: z.string(),
      promo_until: z.string(),
      quantity_left: whole,
      variants: z.array(
        z
          .object({
            variant_id: z.string(),
            name: z.string(),
            is_active: z.boolean(),
            price: optionalNumber(t),
            promo_price: optionalNumber(t),
            quantity_left: whole,
          })
          .refine(
            ({ price, promo_price }) =>
              !promo_price.trim() || (!!price.trim() && isLower(promo_price, price)),
            lower
          )
      ),
    })
    .refine(({ price, promo_price }) => !promo_price.trim() || isLower(promo_price, price), lower);
  const { register, control, submit, watch, formError, formState } = useApiForm(
    schema,
    toValues(product, listing)
  );
  const { errors, isSubmitting, dirtyFields } = formState;
  const details = useFieldArray({ control, name: 'details', keyName: 'key' });
  const [unitId, price, promo, variants] = watch(['unit_id', 'price', 'promo_price', 'variants']);

  const units = [{ unit: product.base_unit, quantity: '1' }, ...product.packagings];
  const unit = units.find((candidate) => candidate.unit.id === unitId) ?? units[0];

  const save = (publish: boolean) =>
    submit(async (values) => {
      const { data } = await act(async (id) => {
        const saved = await listingsApi.save(id, listing?.id, {
          ...(listing ? {} : { product_id: product.id }),
          title: values.title,
          market_category_id: textOrNull(values.market_category_id),
          description: textOrNull(values.description),
          details: values.details,
          unit_id: values.unit_id,
          price: decimalOrNull(values.price),
          promo_price: decimalOrNull(values.promo_price),
          promo_from: textOrNull(values.promo_from),
          promo_until: textOrNull(values.promo_until),
          // Envoyée seulement si on l'a changée : des ventes ont pu la réduire pendant la saisie
          ...(dirtyFields.quantity_left || !listing
            ? { quantity_left: values.quantity_left.trim() ? Number(values.quantity_left) : null }
            : {}),
          variants: values.variants.map((variant, index) => ({
            variant_id: variant.variant_id,
            is_active: variant.is_active,
            price: decimalOrNull(variant.price),
            promo_price: decimalOrNull(variant.promo_price),
            ...(dirtyFields.variants?.[index]?.quantity_left || !listing
              ? {
                  quantity_left: variant.quantity_left.trim()
                    ? Number(variant.quantity_left)
                    : null,
                }
              : {}),
          })),
        });
        return publish && saved.data.missing.length === 0
          ? listingsApi.setStatus(id, saved.data.id, 'publish')
          : saved;
      });
      if (publish && data.missing.length > 0)
        toast(t('listing.savedIncomplete'), { duration: 8000 });
      else
        toast.success(
          t(
            !publish
              ? 'common.saved'
              : data.status === 'pending'
                ? 'listing.done.pending'
                : 'listing.done.published'
          )
        );
      void navigate(`/store/listings/${data.id}`, { replace: true });
    });
  const canPublish = !listing || ['draft', 'paused', 'rejected'].includes(listing.status);

  return (
    <form
      onSubmit={(event) => void save(false)(event)}
      noValidate
      className="space-y-6"
      aria-label={t('listing.form')}
    >
      <fieldset disabled={isRemoved} className="space-y-6">
        <DetailSection id="listing-photos" title={t('listing.photos')}>
          <ProductPhotos
            productId={product.id}
            canEdit={!isRemoved && can('manage_listings', 'edit_products')}
          />
        </DetailSection>

        <DetailSection id="listing-text" title={t('listing.text')}>
          <div className="grid gap-5">
            <Field
              label={t('listing.title')}
              hint={t('listing.titleHint')}
              error={errors.title?.message}
              {...register('title')}
            />
            <ComboboxField
              label={t('listing.category')}
              error={errors.market_category_id?.message}
              source={names.source}
              options={[{ value: '', label: t('common.choose') }, ...names.categoryOptions]}
              {...register('market_category_id')}
            />
            <TextareaField
              label={t('common.description')}
              rows={6}
              error={errors.description?.message}
              {...register('description')}
            />
          </div>
          <h3 className="text-sm font-medium">{t('listing.details')}</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('listing.detailsHint')}
          </p>
          {details.fields.length > 0 && (
            <ul className="space-y-4">
              {details.fields.map((field, index) => (
                <li
                  key={field.key}
                  className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[1fr_1.6fr_auto]"
                >
                  <Field
                    label={t('listing.detailLabel')}
                    className="col-span-2 sm:col-span-1"
                    error={errors.details?.[index]?.label?.message}
                    {...register(`details.${index}.label`)}
                  />
                  <Field
                    label={t('listing.detailValue')}
                    error={errors.details?.[index]?.value?.message}
                    {...register(`details.${index}.value`)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-7"
                    aria-label={t('listing.removeDetail', { number: index + 1 })}
                    onClick={() => details.remove(index)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            disabled={details.fields.length >= 15}
            onClick={() => details.append({ label: '', value: '' })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('listing.addDetail')}
          </Button>
        </DetailSection>

        <DetailSection id="listing-price" title={t('listing.price')}>
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label={t('listing.unit')}
              hint={t('listing.unitHint')}
              className="sm:col-span-2 sm:max-w-sm"
              error={errors.unit_id?.message}
              options={units.map(({ unit: { id, ...sold }, quantity: content }) => ({
                value: id,
                label: references.unit(sold),
                hint:
                  id === product.base_unit.id
                    ? undefined
                    : `${number(content)} ${product.base_unit.symbol}`,
              }))}
              {...register('unit_id')}
            />
            <DecimalField
              label={t('listing.publicPrice')}
              error={errors.price?.message}
              {...register('price')}
            />
            <DecimalField
              label={t('listing.promoPrice')}
              hint={t('listing.promoHint')}
              error={errors.promo_price?.message}
              {...register('promo_price')}
            />
            {promo.trim() !== '' && (
              <>
                <DateField
                  label={t('listing.promoFrom')}
                  error={errors.promo_from?.message}
                  {...register('promo_from')}
                />
                <DateField
                  label={t('listing.promoUntil')}
                  error={errors.promo_until?.message}
                  {...register('promo_until')}
                />
              </>
            )}
          </div>
          {can('manage_landed_costs') &&
            can('manage_price_suggestions', 'manage_profitability') && (
              <ListingCost
                productId={product.id}
                content={unit?.quantity ?? '1'}
                price={parseDecimal(promo) ?? parseDecimal(price)}
              />
            )}
        </DetailSection>

        {variants.length > 0 ? (
          <DetailSection id="listing-variants" title={t('listing.variants')}>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('listing.variantsHint')}
            </p>
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {variants.map((variant, index) => (
                <li key={variant.variant_id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <CheckboxField
                    label={variant.name}
                    {...register(`variants.${index}.is_active`)}
                  />
                  {variant.is_active && (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <DecimalField
                        label={t('listing.variantPrice')}
                        placeholder={price}
                        error={errors.variants?.[index]?.price?.message}
                        {...register(`variants.${index}.price`)}
                      />
                      <DecimalField
                        label={t('listing.promoPrice')}
                        error={errors.variants?.[index]?.promo_price?.message}
                        {...register(`variants.${index}.promo_price`)}
                      />
                      <Field
                        label={t('listing.limit')}
                        inputMode="numeric"
                        dir="ltr"
                        error={errors.variants?.[index]?.quantity_left?.message}
                        {...register(`variants.${index}.quantity_left`)}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </DetailSection>
        ) : (
          <DetailSection id="listing-quantity" title={t('listing.quantity')}>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {product.track_inventory ? t('listing.quantityHint') : t('listing.untrackedHint')}
            </p>
            {listing && listing.available !== null && (
              <p className="text-sm">
                {t('listing.availableNow')}{' '}
                <bdi className="font-medium">{formatNumber(listing.available)}</bdi>
              </p>
            )}
            <Field
              label={t('listing.limit')}
              hint={t('listing.limitHint')}
              className="max-w-xs"
              inputMode="numeric"
              dir="ltr"
              error={errors.quantity_left?.message}
              {...register('quantity_left')}
            />
          </DetailSection>
        )}

        {formError && <Alert tone="error">{formError}</Alert>}
        {!isRemoved && (
          <div className="flex flex-wrap gap-3">
            {canPublish && (
              <Button loading={isSubmitting} onClick={(event) => void save(true)(event)}>
                {t('listing.saveAndPublish')}
              </Button>
            )}
            <Button
              type="submit"
              variant={canPublish ? 'outline' : 'primary'}
              loading={isSubmitting}
            >
              {t(canPublish ? 'listing.saveDraft' : 'common.save')}
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
