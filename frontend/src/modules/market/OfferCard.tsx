import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ImageIcon } from 'lucide-react';
import type { OfferCard as Card } from '../../shared/types';
import { OfferPrice, StockNote } from './OfferPrice';
import { discountOf, useSoldBy } from './offerText';

export function OfferCard({
  offer,
  showShop = true,
}: {
  offer: Card;
  showShop?: boolean | undefined;
}) {
  const soldBy = useSoldBy()(offer);
  const discount = discountOf(offer.price, offer.regular_price);
  const isOut = offer.availability === 'out';

  return (
    <article className="group relative flex min-w-0 flex-col">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800">
        {offer.image ? (
          <img
            src={offer.image.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${isOut ? 'opacity-50' : ''}`}
          />
        ) : (
          <ImageIcon
            className="absolute inset-0 m-auto h-8 w-8 text-neutral-400"
            aria-hidden="true"
          />
        )}
        {discount && !isOut && (
          <span
            dir="ltr"
            className="absolute start-2 top-2 rounded-md bg-market-700 px-2 py-0.5 text-sm font-bold text-white"
          >
            {discount}
          </span>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="line-clamp-2 text-sm leading-snug sm:text-base sm:leading-snug">
          {/* Toute la carte est le lien, sans en répéter le contenu à une lecture vocale */}
          <Link
            to={`/market/p/${offer.slug}`}
            dir="auto"
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-teal-500 focus-visible:after:ring-offset-2"
          >
            {offer.title}
          </Link>
        </h3>
        <OfferPrice price={offer.price} regularPrice={offer.regular_price} from={offer.has_range} />
        {soldBy && <p className="text-sm text-neutral-600 dark:text-neutral-400">{soldBy}</p>}
        <StockNote availability={offer.availability} left={offer.left} />
        {showShop && (
          <p
            dir="auto"
            className="truncate text-sm text-neutral-600 dark:text-neutral-400 rtl:text-right"
          >
            {offer.store.name}
          </p>
        )}
      </div>
    </article>
  );
}

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 md:grid-cols-3';

export function OfferGrid({
  offers,
  showShop,
  wide = false,
}: {
  offers: Card[];
  showShop?: boolean | undefined;
  /** Toute la largeur de la page : une colonne de plus. */
  wide?: boolean;
}) {
  return (
    <div className={`${GRID} ${wide ? 'lg:grid-cols-4' : 'xl:grid-cols-4'}`}>
      {offers.map((offer) => (
        <OfferCard key={offer.id} offer={offer} showShop={showShop} />
      ))}
    </div>
  );
}

/** Mêmes proportions que les cartes : la page ne saute pas quand elles arrivent. */
export function OfferSkeletons({ count = 8, wide = false }: { count?: number; wide?: boolean }) {
  return (
    <div className={`${GRID} ${wide ? 'lg:grid-cols-4' : 'xl:grid-cols-4'}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-3">
          <div className="skeleton aspect-square rounded-xl" />
          <div className="skeleton h-4 w-3/4" />
          <div className="skeleton h-5 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Rangée de la page d'accueil, avec le lien vers la suite. */
export function Row({
  id,
  title,
  more,
  children,
}: {
  id: string;
  title: string;
  more?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-xl font-bold tracking-tight sm:text-2xl rtl:tracking-normal">
          {title}
        </h2>
        {more && (
          <Link
            to={more.to}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded text-sm font-medium text-market-700 hover:underline dark:text-market-400"
          >
            {more.label}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
