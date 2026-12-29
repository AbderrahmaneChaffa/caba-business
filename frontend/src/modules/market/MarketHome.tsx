import { Link } from 'react-router-dom';
import { Banknote, MapPin, PackageCheck } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { QueryView } from '../../shared/components/QueryView';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MarketHome as Home } from '../../shared/types';
import { categoryIcon } from './categoryIcons';
import { OfferGrid, OfferSkeletons, Row } from './OfferCard';
import { ShopGrid } from './ShopCard';
import { useMarketHome, useMarketTitle } from './useMarket';

const FACTS = [
  { icon: Banknote, title: 'market.fact.pay', text: 'market.fact.payText' },
  { icon: MapPin, title: 'market.fact.deliver', text: 'market.fact.deliverText' },
  { icon: PackageCheck, title: 'market.fact.order', text: 'market.fact.orderText' },
] as const;

export function MarketHome() {
  const { t } = useI18n();
  const query = useMarketHome();
  useMarketTitle();

  return (
    <div className="space-y-14">
      <Intro categories={query.data?.categories} />
      {query.isPending ? <OfferSkeletons wide /> : <QueryView query={query}>{Rows}</QueryView>}
      <section
        aria-label={t('market.how')}
        className="grid gap-6 border-t pt-10 dark:border-neutral-800 sm:grid-cols-3"
      >
        {FACTS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-3">
            <Icon
              className="mt-0.5 h-6 w-6 shrink-0 text-market-600 dark:text-market-400"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-semibold">{t(title)}</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t(text)}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function Intro({ categories }: { categories: Home['categories'] | undefined }) {
  const { t } = useI18n();
  const { category } = useMarketNames();
  // Une catégorie vide ne mène nulle part
  const filled = categories?.filter((item) => item.listings_count > 0).slice(0, 8) ?? [];

  return (
    <section className="rounded-2xl bg-market-50 px-5 py-8 dark:bg-market-950/40 sm:px-8 sm:py-10">
      <h1 className="max-w-2xl text-balance text-3xl font-bold tracking-tight text-navy-950 dark:text-white sm:text-4xl rtl:leading-snug rtl:tracking-normal">
        {t('market.heading')}
      </h1>
      <p className="mt-3 max-w-xl text-pretty text-neutral-700 dark:text-neutral-300">
        {t('market.intro')}
      </p>
      {filled.length > 0 && (
        <ul className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {filled.map((item) => {
            const Icon = categoryIcon(item.icon);
            return (
              <li key={item.slug}>
                <Link
                  to={`/market/search?category=${item.slug}`}
                  className="flex h-full min-h-16 flex-col items-start gap-1.5 rounded-xl bg-white p-3 text-sm font-medium shadow-card transition-shadow hover:shadow-card-hover dark:bg-neutral-900 sm:flex-row sm:items-center sm:gap-3"
                >
                  <Icon
                    className="h-6 w-6 shrink-0 text-market-600 dark:text-market-400"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 max-w-full hyphens-auto break-words">
                    {category(item)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Rows(home: Home) {
  return <HomeRows home={home} />;
}

function HomeRows({ home }: { home: Home }) {
  const { t } = useI18n();
  const more = t('market.seeAll');

  if (home.newest.length === 0 && home.stores.length === 0) {
    return (
      <div className="py-6 text-center">
        <h2 className="text-xl font-bold">{t('market.nothingYet')}</h2>
        <p className="mx-auto mt-2 max-w-md text-neutral-600 dark:text-neutral-400">
          {t('market.nothingYetText')}
        </p>
        <Button asChild variant="market" className="mt-5">
          <Link to="/register">{t('market.openShop')}</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-14">
      {home.promotions.length > 0 && (
        <Row
          id="promotions"
          title={t('market.promotions')}
          more={{ to: '/market/search?promo=1', label: more }}
        >
          <OfferGrid offers={home.promotions} wide />
        </Row>
      )}
      {home.popular.length > 0 && (
        <Row
          id="popular"
          title={t('market.popular')}
          more={{ to: '/market/search?sort=popular', label: more }}
        >
          <OfferGrid offers={home.popular} wide />
        </Row>
      )}
      {home.newest.length > 0 && (
        <Row id="newest" title={t('market.newest')} more={{ to: '/market/search', label: more }}>
          <OfferGrid offers={home.newest} wide />
        </Row>
      )}
      {home.stores.length > 0 && (
        <Row id="shops" title={t('market.shops')} more={{ to: '/market/shops', label: more }}>
          <ShopGrid shops={home.stores} />
        </Row>
      )}
    </div>
  );
}
