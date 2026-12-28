import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Banknote } from 'lucide-react';
import { z } from 'zod';
import { marketAccountApi, marketApi, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { Field } from '../../shared/components/Field';
import { QueryView } from '../../shared/components/QueryView';
import { ComboboxField, SelectField, TextareaField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useSendKey } from '../../shared/hooks/useSendKey';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Cart, SavedAddress } from '../../shared/types';
import {
  optionalEmail,
  optionalText,
  phoneNumber,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';
import { MAX_ADDRESSES, useAccountCache, useAddresses } from './account/useAccount';
import { CartTotals } from './CartTotals';
import type { PlacedState } from './PlacedPage';
import { useCart, useCartStore } from './useCart';
import { useMarketTitle } from './useMarket';
import { useWilaya } from './useWilaya';

/** Coordonnées, récapitulatif et envoi. Aucun compte n'est demandé ; avec un compte, tout est rempli d'avance. */
export function CheckoutPage() {
  const { t } = useI18n();
  const { kept, query, request, isStale } = useCart();
  const { isLoading: isOpening, isAuthenticated } = useAuth();
  const addresses = useAddresses();
  // À l'ouverture seulement : l'envoi vide le panier, et la confirmation doit suivre
  const [wasEmpty] = useState(kept.length === 0);
  useMarketTitle(t('checkout.title'));

  if (wasEmpty) return <Navigate to="/market/cart" replace />;
  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/market/cart"
          className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded text-sm text-neutral-600 hover:underline dark:text-neutral-400"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t('checkout.back')}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
          {t('checkout.title')}
        </h1>
      </div>
      {!isAuthenticated && !isOpening && (
        <p className="text-sm text-neutral-700 dark:text-neutral-300">
          {t('account.already')}{' '}
          <Link
            to="/market/login"
            state={{ from: '/market/checkout' }}
            className="inline-flex min-h-9 items-center rounded font-medium text-market-700 underline dark:text-market-400"
          >
            {t('login.submit')}
          </Link>
        </p>
      )}
      {/* Le formulaire se remplit à son ouverture : il attend le compte et ses adresses */}
      <QueryView query={isOpening || addresses.isLoading ? { ...query, data: undefined } : query}>
        {(cart) => (
          <Form
            cart={cart}
            request={request}
            isStale={isStale}
            onRead={query.refetch}
            addresses={addresses.data ?? NONE}
          />
        )}
      </QueryView>
    </div>
  );
}

const NONE: SavedAddress[] = [];

function Form({
  cart,
  request,
  isStale,
  onRead,
  addresses,
}: Pick<ReturnType<typeof useCart>, 'request' | 'isStale'> & {
  cart: Cart;
  onRead: () => Promise<unknown>;
  addresses: SavedAddress[];
}) {
  const { t, locale } = useI18n();
  const { user, isAuthenticated, isVerified } = useAuth();
  const { setAddresses, refreshOrders } = useAccountCache();
  const { amount } = useAmounts();
  const names = useMarketNames();
  const navigate = useNavigate();
  const once = useSendKey();
  const clear = useCartStore((state) => state.clear);
  const { wilaya, setWilaya } = useWilaya();
  const [isChanged, setChanged] = useState(false);
  const [isSaving, setSaving] = useState(false);
  // L'habituelle d'abord ; si une wilaya est déjà choisie, une adresse de cette wilaya : le prix ne change pas
  const [preferred] = useState(() =>
    addresses.find((address) => !wilaya || String(address.wilaya) === wilaya)
  );
  const isDelivery = cart.stores.some(({ fulfilment }) => fulfilment === 'delivery');

  const { register, submit, watch, setValue, formError, setFormError, formState } = useApiForm(
    z.object({
      contact_name: requiredText(t, 120),
      contact_phone: phoneNumber(t),
      contact_email: optionalEmail(t),
      commune: optionalText(t, 80),
      address: isDelivery ? requiredText(t, 255) : optionalText(t, 255),
      note: optionalText(t, 500),
    }),
    {
      contact_name: preferred?.contact_name ?? user?.name ?? '',
      contact_phone: preferred?.contact_phone ?? user?.phone ?? '',
      contact_email: user?.email ?? '',
      commune: preferred?.commune ?? '',
      address: preferred?.address ?? '',
      note: '',
    }
  );
  const { errors, isSubmitting } = formState;
  useEffect(() => {
    if (!wilaya && preferred) setWilaya(String(preferred.wilaya));
  }, [wilaya, preferred, setWilaya]);

  // Une adresse retouchée n'est plus celle du compte
  const written = watch();
  const chosen = addresses.find(
    (saved) =>
      saved.contact_name === written.contact_name &&
      saved.contact_phone === written.contact_phone &&
      saved.address === written.address &&
      (saved.commune ?? '') === written.commune &&
      String(saved.wilaya) === wilaya
  );
  const choose = (id: string) => {
    const saved = addresses.find((address) => address.id === id);
    setValue('address', saved?.address ?? '');
    setValue('commune', saved?.commune ?? '');
    if (!saved) return;
    setValue('contact_name', saved.contact_name);
    setValue('contact_phone', saved.contact_phone);
    setWilaya(String(saved.wilaya));
  };
  const canSave = isDelivery && isVerified && !chosen && addresses.length < MAX_ADDRESSES;

  const saveAddress = (values: typeof written) =>
    marketAccountApi
      .saveAddress(null, {
        label: null,
        contact_name: values.contact_name,
        contact_phone: values.contact_phone,
        wilaya: Number(wilaya),
        commune: textOrNull(values.commune),
        address: values.address,
        is_default: false,
      })
      .then(setAddresses)
      .catch(() => toast.error(t('account.addressNotSaved')));

  const onSubmit = submit(async (values) => {
    setChanged(false);
    try {
      const orders = await once((key) =>
        marketApi.placeOrder(
          {
            ...request,
            contact_name: values.contact_name,
            contact_phone: values.contact_phone,
            contact_email: textOrNull(values.contact_email),
            commune: isDelivery ? textOrNull(values.commune) : null,
            address: isDelivery ? textOrNull(values.address) : null,
            note: textOrNull(values.note),
            locale,
            expected_total: cart.total,
          },
          key
        )
      );
      // La commande est partie : une adresse non enregistrée ne doit pas laisser croire le contraire
      if (canSave && isSaving) void saveAddress(values);
      void refreshOrders();
      const state: PlacedState = {
        orders,
        email: textOrNull(values.contact_email),
        isGuest: !isAuthenticated,
      };
      navigate('/market/orders/sent', { replace: true, state });
      clear();
    } catch (error) {
      const { code } = toApiFailure(error);
      if (code === 'ALREADY_RECORDED') return setFormError(t('checkout.alreadySent'));
      if (code !== 'CART_CHANGED') throw error;
      // Rien n'est enregistré : la personne voit le nouveau prix avant de décider
      await onRead();
      setChanged(true);
    }
  });

  const payments = [...new Set(cart.stores.map(({ payment_method }) => payment_method))];

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="grid items-start gap-8 lg:grid-cols-[1fr_24rem]"
    >
      <div className="min-w-0 space-y-8">
        <fieldset className="space-y-4">
          <legend className="mb-4 text-lg font-bold">{t('checkout.contact')}</legend>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field
              label={t('checkout.name')}
              autoComplete="name"
              error={errors.contact_name?.message}
              {...register('contact_name')}
            />
            <Field
              label={t('checkout.phone')}
              type="tel"
              dir="ltr"
              autoComplete="tel"
              hint={t('checkout.phoneHint')}
              error={errors.contact_phone?.message}
              {...register('contact_phone')}
            />
          </div>
          <Field
            label={t('checkout.email')}
            type="email"
            dir="ltr"
            autoComplete="email"
            hint={t('checkout.emailHint')}
            error={errors.contact_email?.message}
            {...register('contact_email')}
          />
        </fieldset>

        {isDelivery && (
          <fieldset className="space-y-4">
            <legend className="mb-4 text-lg font-bold">{t('checkout.deliveryAddress')}</legend>
            {addresses.length > 0 && (
              <SelectField
                label={t('account.savedAddress')}
                value={chosen?.id ?? 'other'}
                onChange={(event) => choose(event.target.value)}
                options={[
                  ...addresses.map((saved) => ({
                    value: saved.id,
                    label: [saved.label, saved.address, names.wilaya(saved.wilaya)]
                      .filter(Boolean)
                      .join(', '),
                  })),
                  { value: 'other', label: t('account.otherAddress') },
                ]}
              />
            )}
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <ComboboxField
                label={t('checkout.wilaya')}
                value={wilaya}
                onChange={(event) => setWilaya(event.target.value)}
                source={names.source}
                options={names.wilayaOptions}
                placeholder={t('market.chooseWilaya')}
              />
              <Field
                label={t('checkout.commune')}
                autoComplete="address-level2"
                error={errors.commune?.message}
                {...register('commune')}
              />
            </div>
            <Field
              label={t('checkout.address')}
              autoComplete="street-address"
              hint={t('checkout.addressHint')}
              error={errors.address?.message}
              {...register('address')}
            />
            {canSave && (
              <CheckboxField
                label={t('account.keepAddress')}
                checked={isSaving}
                onChange={(event) => setSaving(event.target.checked)}
              />
            )}
          </fieldset>
        )}

        <TextareaField
          label={t('checkout.note')}
          maxLength={500}
          error={errors.note?.message}
          {...register('note')}
        />
      </div>

      <section
        aria-labelledby="recap"
        className="space-y-5 rounded-xl border p-5 dark:border-neutral-800 lg:sticky lg:top-40"
      >
        <h2 id="recap" className="text-lg font-bold">
          {t('cart.summary')}
        </h2>
        {cart.stores.map((part) => (
          <div key={part.store.slug} className="space-y-2 text-sm">
            <p className="flex flex-wrap justify-between gap-x-3 font-semibold">
              <span dir="auto">{part.store.name}</span>
              <span className="font-normal text-neutral-600 dark:text-neutral-400">
                {t(`order.fulfilment.${part.fulfilment}`)}
              </span>
            </p>
            <ul className="space-y-1.5">
              {part.lines.map((line) => (
                <li
                  key={`${line.listing_id} ${line.variant_id}`}
                  className="flex justify-between gap-4"
                >
                  <span dir="auto" className="min-w-0 break-words rtl:text-right">
                    <bdi className="tabular-nums">{line.quantity} ×</bdi> {line.title}
                    {line.variant && ` (${line.variant})`}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">{amount(line.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <CartTotals cart={cart} isStale={isStale} />
        <div className="flex gap-3 rounded-lg bg-market-50 p-3 text-sm dark:bg-market-950/50">
          <Banknote
            className="h-5 w-5 shrink-0 text-market-700 dark:text-market-400"
            aria-hidden="true"
          />
          <div>
            <h3 className="sr-only">{t('checkout.payment')}</h3>
            {payments.map((method) => (
              <p key={method}>{t(`checkout.pay.${method}`)}</p>
            ))}
          </div>
        </div>
        {isChanged && <Alert tone="warning">{t('checkout.changed')}</Alert>}
        {formError && <Alert tone="error">{formError}</Alert>}
        {!cart.is_ready && !isStale && (
          <Alert
            tone="warning"
            action={
              <Button asChild size="sm" variant="outline">
                <Link to="/market/cart">{t('cart.see')}</Link>
              </Button>
            }
          >
            {t(isDelivery && !wilaya ? 'cart.chooseWilaya' : 'cart.fix')}
          </Alert>
        )}
        <Button
          type="submit"
          variant="market"
          size="lg"
          fullWidth
          loading={isSubmitting}
          disabled={!cart.is_ready || isStale}
        >
          {t('checkout.confirm')}
        </Button>
        <div className="space-y-2 text-sm text-neutral-600 dark:text-neutral-400">
          <p>{t('checkout.after')}</p>
          <p>{t('checkout.privacy')}</p>
        </div>
      </section>
    </form>
  );
}
