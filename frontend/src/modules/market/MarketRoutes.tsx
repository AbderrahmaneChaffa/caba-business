import { Link, Route, Routes } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher';
import LoadingScreen from '../../shared/components/LoadingScreen';
import { ServerUnreachable } from '../../shared/components/ServerUnreachable';
import { useMarketInfo } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { MarketHome } from './MarketHome';
import { MarketLayout } from './MarketLayout';
import { MarketLogo } from './MarketLogo';
import { Gone } from './MarketView';
import { OfferPage } from './OfferPage';
import { OfferSearch } from './OfferSearch';
import { ShopPage } from './ShopPage';
import { Shops } from './Shops';
import { useMarketTitle } from './useMarket';

/** Pages publiques de Caba Market. Un seul fichier, que les commerçants n'ont pas à télécharger. */
export default function MarketRoutes() {
  const { t } = useI18n();
  const { data, error, refetch } = useMarketInfo();

  if (!data)
    return error ? <ServerUnreachable error={error} onRetry={refetch} /> : <LoadingScreen />;
  if (!data.is_open) return <Closed />;
  return (
    <Routes>
      <Route element={<MarketLayout />}>
        <Route index element={<MarketHome />} />
        <Route path="search" element={<OfferSearch />} />
        <Route path="shops" element={<Shops />} />
        <Route path="shops/:slug" element={<ShopPage />} />
        <Route path="p/:slug" element={<OfferPage />} />
        <Route path="*" element={<Gone title={t('market.pageGone')} />} />
      </Route>
    </Routes>
  );
}

/** Avant l'ouverture, décidée par l'administration. */
function Closed() {
  const { t } = useI18n();
  useMarketTitle();
  return (
    <div className="flex min-h-screen flex-col bg-market-50 dark:bg-neutral-950">
      <header className="flex items-center justify-between px-4 py-3 sm:px-8">
        <MarketLogo />
        <LanguageSwitcher />
      </header>
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-start justify-center px-4 pb-24 sm:px-8">
        <h1 className="text-balance text-4xl font-bold tracking-tight text-navy-950 dark:text-white rtl:leading-snug rtl:tracking-normal">
          {t('market.closed')}
        </h1>
        <p className="mt-4 text-lg text-neutral-700 dark:text-neutral-300">
          {t('market.closedText')}
        </p>
        <Button asChild variant="market" size="lg" className="mt-8">
          <Link to="/">{t('market.discoverBusiness')}</Link>
        </Button>
      </main>
    </div>
  );
}
