import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { Trash2 } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { QueryView } from '../../shared/components/QueryView';
import { ComboboxField } from '../../shared/components/SelectField';
import { Thumbnail } from '../../shared/components/Thumbnail';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Cart, CartLine, CartStore } from '../../shared/types';
import { isNegative, isZero, subtract } from '../../shared/utils/decimal';
import { CartTotals } from './CartTotals';
import { OfferPrice } from './OfferPrice';
import { useDelay, useSoldBy } from './offerText';
import { QuantityInput } from './QuantityInput';
import { ShopLogo } from './ShopCard';
import { useCart, useCartStore, type KeptLine } from './useCart';
import { useMarketTitle } from './useMarket';
import { useUsualWilaya } from './account/useAccount';
import { useWilaya } from './useWilaya';

export function CartPage() {
  const { t } = useI18n();
  const { kept, query, isStale } = useCart();
  useMarketTitle(t('cart.title'));

  if (kept.length === 0)
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">{t('cart.empty')}</h1>
        <p className="mx-auto mt-3 max-w-md text-neutral-600 dark:text-neutral-400">
          {t('cart.emptyHint')}
        </p>
        <Button asChild variant="market" className="mt-6">
          <Link to="/market/search">{t('market.allProducts')}</Link>
        </Button>
      </div>
    );
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
        {t('cart.title')}
      </h1>
      <QueryView query={query}>
        {(cart) => <Contents cart={cart} kept={kept} isStale={isStale} />}
      </QueryView>
    </div>
  );
}

function Contents({ cart, kept, isStale }: { cart: Cart; kept: KeptLine[]; isStale: boolean }) {
  const { t } = useI18n();
  const remove = useCartStore((state) => state.remove);
  const names = useMarketNames();
  const { wilaya, setWilaya } = useWilaya();
  useUsualWilaya();
  // Déjà retirés du panier pendant que la réponse arrivait
  const gone = kept.filter((line) =>
    cart.gone.some(
      (item) => item.listing_id === line.listing_id && item.variant_id === line.variant_id
    )
  );
  const canDeliver = cart.stores.some(({ store }) => store.delivery_enabled);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-6">
        {gone.length > 0 && (
          <Alert
            tone="warning"
            action={
              <Button size="sm" variant="outline" onClick={() => remove(gone)}>
                {t('cart.removeGone')}
              </Button>
            }
          >
            {t('cart.gone', {
              count: gone.length,
              label: gone.map(({ title }) => title).join(', '),
            })}
          </Alert>
        )}
        {cart.stores.length > 1 && (
          <p className="text-neutral-700 dark:text-neutral-300">
            {t('cart.several', { count: cart.stores.length })}
          </p>
        )}
        {cart.stores.map((part) => (
          <StorePart key={part.store.slug} part={part} />
        ))}
      </div>

      <section
        aria-labelledby="summary"
        className="space-y-5 rounded-xl border p-5 dark:border-neutral-800 lg:sticky lg:top-40"
      >
        <h2 id="summary" className="text-lg font-bold">
          {t('cart.summary')}
        </h2>
        {canDeliver && (
          <ComboboxField
            label={t('market.deliverTo')}
            value={wilaya}
            onChange={(event) => setWilaya(event.target.value)}
            source={names.source}
            options={names.wilayaOptions}
            placeholder={t('market.chooseWilaya')}
          />
        )}
        <CartTotals cart={cart} isStale={isStale} />
        <div className="space-y-2">
          {cart.is_ready ? (
            <Button asChild variant="market" size="lg" fullWidth>
              <Link to="/market/checkout">{t('cart.checkout')}</Link>
            </Button>
          ) : (
            <>
              <Button variant="market" size="lg" fullWidth disabled>
                {t('cart.checkout')}
              </Button>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t(canDeliver && !wilaya ? 'cart.chooseWilaya' : 'cart.fix')}
              </p>
            </>
          )}
          <Button asChild variant="ghost" fullWidth>
            <Link to="/market/search">{t('cart.continue')}</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

/** Part d'une boutique : ses articles, puis comment les recevoir. */
function StorePart({ part }: { part: CartStore }) {
  const { store, lines } = part;
  return (
    <section
      aria-label={store.name}
      className="overflow-hidden rounded-xl border dark:border-neutral-800"
    >
      <h2 className="border-b p-4 dark:border-neutral-800">
        <Link
          to={`/market/shops/${store.slug}`}
          className="inline-flex max-w-full items-center gap-3 rounded font-semibold hover:underline"
        >
          <ShopLogo logo={store.logo} className="h-9 w-9" />
          <span dir="auto" className="truncate">
            {store.name}
          </span>
        </Link>
      </h2>
      <ul className="divide-y dark:divide-neutral-800">
        {lines.map((line) => (
          <Line key={`${line.listing_id} ${line.variant_id}`} line={line} />
        ))}
      </ul>
      <Receive part={part} />
    </section>
  );
}

function Line({ line }: { line: CartLine }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const soldBy = useSoldBy()(line);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const remove = useCartStore((state) => state.remove);
  // Ce que la personne vient de choisir ; les montants suivent dès que l'API a répondu
  const quantity = useCartStore(
    ({ lines }) =>
      lines.find(
        (item) => item.listing_id === line.listing_id && item.variant_id === line.variant_id
      )?.quantity
  );
  const name = line.variant ? `${line.title} (${line.variant})` : line.title;
  const { available } = line;
  if (quantity === undefined) return null;

  return (
    <li className="flex gap-4 p-4">
      <Thumbnail
        picture={line.image}
        className={clsx('h-20 w-20 sm:h-24 sm:w-24', line.issue === 'out' && 'opacity-50')}
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              to={`/market/p/${line.slug}`}
              dir="auto"
              className="block break-words rounded font-medium hover:underline rtl:text-right"
            >
              {line.title}
            </Link>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {[line.variant, soldBy].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('cart.remove', { name })}
            onClick={() => remove([line])}
            className="-me-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-loss-700 dark:hover:bg-neutral-800 dark:hover:text-loss-400"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <OfferPrice price={line.price} regularPrice={line.regular_price} />
        {line.issue === 'out' ? (
          <p className="text-sm font-medium text-loss-700 dark:text-loss-400">{t('cart.out')}</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <QuantityInput
              name={name}
              value={quantity}
              onChange={(next) => setQuantity(line, next)}
            />
            <span className="whitespace-nowrap font-semibold tabular-nums">
              {amount(line.total)}
            </span>
          </div>
        )}
        {line.issue === 'limited' && available !== null && (
          <p className="flex flex-wrap items-center gap-3 text-sm font-medium text-loss-700 dark:text-loss-400">
            {t('cart.limited', { count: available })}
            <Button size="sm" variant="outline" onClick={() => setQuantity(line, available)}>
              {t('cart.takeLeft', { count: available })}
            </Button>
          </p>
        )}
      </div>
    </li>
  );
}

function Receive({ part }: { part: CartStore }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const names = useMarketNames();
  const delay = useDelay();
  const setFulfilment = useCartStore((state) => state.setFulfilment);
  const { store, fulfilment, delivery_fee: fee, is_undeliverable: isUndeliverable } = part;
  // Le choix se voit aussitôt, sans attendre les montants
  const chosen = useCartStore((state) => state.fulfilments[store.slug]) ?? fulfilment;
  const missing =
    store.free_delivery_from !== null && fee !== null && !isZero(fee)
      ? subtract(store.free_delivery_from, part.subtotal)
      : null;
  const place = [store.address, store.commune, names.wilaya(store.wilaya)]
    .filter(Boolean)
    .join(', ');

  const details =
    fulfilment === 'pickup' ? (
      <>
        <p dir="auto">{place}</p>
        {store.pickup_note && (
          <p dir="auto" className="whitespace-pre-line">
            {store.pickup_note}
          </p>
        )}
      </>
    ) : isUndeliverable ? (
      <p className="font-medium text-loss-700 dark:text-loss-400">
        {t(store.pickup_enabled ? 'cart.notDeliveredPickup' : 'cart.notDelivered')}
      </p>
    ) : fee === null ? (
      <p>{t('cart.chooseWilaya')}</p>
    ) : (
      <>
        <p>
          <strong className="text-neutral-900 dark:text-white">
            {isZero(fee) ? t('market.free') : amount(fee)}
          </strong>
          {delay(part) && ` · ${delay(part)}`}
        </p>
        {missing !== null && !isNegative(missing) && (
          <p>{t('cart.freeSoon', { amount: amount(missing) })}</p>
        )}
        {store.delivery_note && (
          <p dir="auto" className="whitespace-pre-line">
            {store.delivery_note}
          </p>
        )}
      </>
    );

  return (
    <fieldset className="border-t bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900/50">
      <legend className="sr-only">{t('cart.receive')}</legend>
      {store.delivery_enabled && store.pickup_enabled ? (
        <div className="flex flex-wrap gap-x-6">
          {(['delivery', 'pickup'] as const).map((value) => (
            <label key={value} className="inline-flex min-h-11 items-center gap-2.5 font-medium">
              <input
                type="radio"
                name={`fulfilment-${store.slug}`}
                checked={chosen === value}
                onChange={() => setFulfilment(store.slug, value)}
                className="h-4 w-4 accent-market-700 dark:accent-market-400"
              />
              {t(`order.fulfilment.${value}`)}
            </label>
          ))}
        </div>
      ) : (
        <p className="font-medium">{t(`order.fulfilment.${fulfilment}`)}</p>
      )}
      <div className="mt-1 space-y-1 text-sm text-neutral-600 dark:text-neutral-400">{details}</div>
    </fieldset>
  );
}
