import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Offer } from '../../shared/types';
import { AddToCart } from './AddToCart';
import { DeliveryEstimate } from './DeliveryEstimate';
import { Gallery } from './Gallery';
import { MarketView } from './MarketView';
import { OfferGrid, Row } from './OfferCard';
import { OfferPrice, StockNote } from './OfferPrice';
import { discountOf, useSoldBy } from './offerText';
import { ReportButton } from './ReportButton';
import { ShopLogo } from './ShopCard';
import { useMarketTitle, useOffer } from './useMarket';

export function OfferPage() {
  const { slug = '' } = useParams();
  const query = useOffer(slug);
  useMarketTitle(query.data?.title);
  return (
    <MarketView query={query} gone="market.offerGone">
      {/* La clé : une autre fiche repart de sa première photo et sans variante choisie */}
      {(offer) => <OfferDetails key={offer.id} offer={offer} />}
    </MarketView>
  );
}

function OfferDetails({ offer }: { offer: Offer }) {
  const { t } = useI18n();
  const { day } = useAmounts();
  const { category } = useMarketNames();
  const soldBy = useSoldBy()(offer);
  const [variantId, setVariantId] = useState(
    () => (offer.variants.length === 1 ? offer.variants[0]?.id : undefined) ?? ''
  );
  const variant = offer.variants.find(({ id }) => id === variantId);
  const shown = variant ?? offer;
  const discount = discountOf(shown.price, shown.regular_price);

  return (
    <div className="space-y-14">
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Gallery images={offer.images} title={offer.title} />

        <div className="min-w-0 space-y-6">
          <div>
            {offer.category && (
              <Link
                to={`/market/search?category=${offer.category.slug}`}
                className="rounded text-sm font-medium text-market-700 hover:underline dark:text-market-400"
              >
                {category(offer.category)}
              </Link>
            )}
            <h1
              dir="auto"
              className="mt-1 break-words text-2xl font-bold leading-tight tracking-tight sm:text-3xl rtl:text-right rtl:tracking-normal"
            >
              {offer.title}
            </h1>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <OfferPrice
                price={shown.price}
                regularPrice={shown.regular_price}
                from={!variant && offer.has_range}
                large
              />
              {discount && (
                <span
                  dir="ltr"
                  className="rounded-md bg-market-700 px-2 py-0.5 text-sm font-bold text-white"
                >
                  {discount}
                </span>
              )}
            </div>
            {soldBy && <p className="text-sm text-neutral-600 dark:text-neutral-400">{soldBy}</p>}
            {shown.regular_price && offer.promo_until && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('market.promoUntil', { date: day(offer.promo_until) })}
              </p>
            )}
            <StockNote availability={shown.availability} left={shown.left} />
          </div>

          {offer.variants.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t('market.chooseVariant')}</legend>
              <div className="flex flex-wrap gap-2">
                {offer.variants.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={item.id === variantId}
                    onClick={() => setVariantId(item.id)}
                    className={clsx(
                      'min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors',
                      item.id === variantId
                        ? 'border-market-700 bg-market-50 text-market-900 dark:border-market-400 dark:bg-market-950/60 dark:text-market-200'
                        : 'border-neutral-300 hover:border-neutral-500 dark:border-neutral-600',
                      item.availability === 'out' && 'line-through opacity-60'
                    )}
                  >
                    {item.name}
                    {item.availability === 'out' && (
                      <span className="sr-only"> ({t('market.soldOut')})</span>
                    )}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <AddToCart key={variantId} offer={offer} variant={variant} />

          <section
            aria-label={t('market.delivery')}
            className="rounded-xl border p-5 dark:border-neutral-800"
          >
            <DeliveryEstimate delivery={offer.store} pickupWilaya={offer.store.wilaya} />
          </section>

          <Link
            to={`/market/shops/${offer.store.slug}`}
            className="flex items-center gap-4 rounded-xl border p-4 transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-600"
          >
            <ShopLogo logo={offer.store.logo} className="h-12 w-12" />
            <span className="min-w-0">
              <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                {t('market.soldByShop')}
              </span>
              <span dir="auto" className="block truncate font-semibold rtl:text-right">
                {offer.store.name}
              </span>
            </span>
          </Link>

          <ReportButton target={{ listing: offer.slug }} />
        </div>
      </div>

      {(offer.description || (offer.details?.length ?? 0) > 0) && (
        <div className="grid gap-10 border-t pt-10 dark:border-neutral-800 lg:grid-cols-[3fr_2fr]">
          {offer.description && (
            <section aria-labelledby="description" className="min-w-0">
              <h2 id="description" className="text-lg font-bold">
                {t('market.description')}
              </h2>
              <p
                dir="auto"
                className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed text-neutral-700 dark:text-neutral-300"
              >
                {offer.description}
              </p>
            </section>
          )}
          {offer.details && offer.details.length > 0 && (
            <section aria-labelledby="details" className="min-w-0">
              <h2 id="details" className="text-lg font-bold">
                {t('market.details')}
              </h2>
              <dl className="mt-3 text-sm">
                {offer.details.map(({ label, value }) => (
                  <div
                    key={label}
                    className="grid grid-cols-[2fr_3fr] gap-4 border-b py-2.5 last:border-0 dark:border-neutral-800"
                  >
                    <dt
                      dir="auto"
                      className="text-neutral-600 dark:text-neutral-400 rtl:text-right"
                    >
                      {label}
                    </dt>
                    <dd dir="auto" className="break-words rtl:text-right">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}

      {offer.similar.length > 0 && (
        <Row id="similar" title={t('market.similar')}>
          <OfferGrid offers={offer.similar} wide />
        </Row>
      )}
    </div>
  );
}
