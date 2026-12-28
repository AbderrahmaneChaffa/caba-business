import { Link } from 'react-router-dom';
import { MapPin, Store } from 'lucide-react';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import type { Picture, ShopCard as Card } from '../../shared/types';

export function ShopLogo({
  logo,
  className = 'h-14 w-14',
}: {
  logo: Picture | null;
  className?: string;
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-800 ${className}`}
    >
      {logo ? (
        <img src={logo.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Store className="h-1/2 w-1/2 text-market-600 dark:text-market-400" aria-hidden="true" />
      )}
    </span>
  );
}

export function ShopCard({ shop }: { shop: Card }) {
  const { wilaya } = useMarketNames();
  return (
    <article className="card-hover relative flex items-center gap-4 p-4">
      <ShopLogo logo={shop.logo} />
      <div className="min-w-0">
        <h3 dir="auto" className="truncate font-semibold rtl:text-right">
          <Link
            to={`/market/shops/${shop.slug}`}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-teal-500"
          >
            {shop.name}
          </Link>
        </h3>
        {shop.headline && (
          <p
            dir="auto"
            className="line-clamp-2 text-sm text-neutral-600 dark:text-neutral-400 rtl:text-right"
          >
            {shop.headline}
          </p>
        )}
        {shop.wilaya !== null && (
          <p className="mt-1 flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {wilaya(shop.wilaya)}
          </p>
        )}
      </div>
    </article>
  );
}

export function ShopGrid({ shops }: { shops: Card[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shops.map((shop) => (
        <ShopCard key={shop.slug} shop={shop} />
      ))}
    </div>
  );
}
