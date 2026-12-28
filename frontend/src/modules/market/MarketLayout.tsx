import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { PackageSearch, Search, ShoppingCart, UserRound } from 'lucide-react';
import { useAuth } from '../../services/auth/AuthContext';
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher';
import { PWAUpdateBanner } from '../../shared/components/PWAUpdateBanner';
import { SupportContact } from '../../shared/components/SupportContact';
import { ThemeToggle } from '../../shared/components/ThemeToggle';
import { useMarketInfo, useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { MarketLogo } from './MarketLogo';
import { ScrollRow } from './ScrollRow';
import { useCartCount } from './useCart';

/** Recherche de l'en-tête. Elle part sur Entrée : le visiteur est peut-être sur une fiche qu'il lit encore. */
function SearchBar() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const current = params.get('search') ?? '';
  const [text, setText] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setText(current), [current]);

  return (
    <form
      role="search"
      className="relative w-full"
      onSubmit={(event) => {
        event.preventDefault();
        const search = text.trim();
        navigate(`/market/search${search ? `?search=${encodeURIComponent(search)}` : ''}`);
        // Le clavier d'un téléphone cacherait les résultats
        input.current?.blur();
      }}
    >
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        aria-label={t('market.search')}
        placeholder={t('market.search')}
        maxLength={100}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="input min-h-11 border-neutral-300 bg-neutral-50 pe-12 text-base sm:text-sm"
      />
      <button
        type="submit"
        aria-label={t('market.searchSubmit')}
        className="absolute inset-y-1 end-1 flex w-10 items-center justify-center rounded-md bg-market-700 text-white hover:bg-market-800"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}

function CategoryBar() {
  const { t } = useI18n();
  const { category } = useMarketNames();
  const { data } = useMarketInfo();
  const [params] = useSearchParams();
  const link = (active: boolean) =>
    clsx(
      'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors',
      active
        ? 'border-market-600 text-market-700 dark:text-market-400'
        : 'border-transparent text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white'
    );
  const onSearch = useLocation().pathname === '/market/search';

  return (
    <nav aria-label={t('market.categories')} className="border-t dark:border-neutral-800">
      <div className="mx-auto max-w-7xl px-1 sm:px-3 lg:px-5">
        <ScrollRow>
          <NavLink to="/market/shops" className={({ isActive }) => link(isActive)}>
            {t('market.shops')}
          </NavLink>
          <Link
            to="/market/search?promo=1"
            className={link(onSearch && params.get('promo') === '1')}
          >
            {t('market.promotions')}
          </Link>
          {data?.categories.map((item) => (
            <Link
              key={item.slug}
              to={`/market/search?category=${item.slug}`}
              className={link(onSearch && params.get('category') === item.slug)}
            >
              {category(item)}
            </Link>
          ))}
        </ScrollRow>
      </div>
    </nav>
  );
}

const ICON_LINK =
  'inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800';

function CartLink() {
  const { t } = useI18n();
  const count = useCartCount();
  return (
    <Link
      to="/market/cart"
      aria-label={t('cart.open', { count })}
      className={clsx(ICON_LINK, 'relative')}
    >
      <ShoppingCart className="h-5 w-5" aria-hidden="true" />
      <span className="hidden sm:inline">{t('cart.title')}</span>
      {count > 0 && (
        <span className="absolute -top-0.5 start-5 min-w-5 rounded-full bg-market-700 px-1 text-center text-xs font-bold leading-5 text-white dark:bg-market-400 dark:text-navy-950">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

function AccountLink() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const label = t(isAuthenticated ? 'account.title' : 'login.submit');
  return (
    <Link
      to={isAuthenticated ? '/market/account' : '/market/login'}
      aria-label={label}
      title={label}
      className={ICON_LINK}
    >
      <UserRound className="h-5 w-5" aria-hidden="true" />
      <span className="hidden xl:inline">{label}</span>
    </Link>
  );
}

/** En-tête et pied de page de toutes les pages publiques de Caba Market. */
export function MarketLayout() {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const isMerchant = Boolean(user?.current_workspace);

  return (
    <div className="caba-market flex min-h-screen flex-col bg-white dark:bg-neutral-950">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-medium focus:not-sr-only focus:absolute focus:start-4 focus:top-4 dark:bg-neutral-900"
      >
        {t('market.skip')}
      </a>
      <PWAUpdateBanner />
      {/* Sur un téléphone, un en-tête fixe cacherait le quart des produits */}
      <header className="z-30 border-b bg-white dark:border-neutral-800 dark:bg-neutral-950 sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 lg:flex-nowrap lg:px-8">
          <Link to="/market" className="me-auto flex rounded-lg lg:me-4">
            <MarketLogo />
          </Link>
          <div className="order-last w-full lg:order-none lg:max-w-2xl lg:flex-1">
            <SearchBar />
          </div>
          <div className="flex items-center gap-0.5 lg:ms-auto">
            <LanguageSwitcher compact />
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            {isMerchant && (
              <Link to="/store" className={clsx(ICON_LINK, 'hidden xl:inline-flex')}>
                {t('market.myWorkspace')}
              </Link>
            )}
            <Link
              to="/market/orders"
              aria-label={t('track.title')}
              title={t('track.title')}
              className={ICON_LINK}
            >
              <PackageSearch className="h-5 w-5" aria-hidden="true" />
            </Link>
            <AccountLink />
            <CartLink />
          </div>
        </div>
        <CategoryBar />
      </header>

      {/* Pendant un chargement, le pied de page reste sous l'écran : il ne saute pas quand le contenu arrive */}
      <main
        id="contenu"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 has-[.skeleton]:min-h-screen sm:px-6 lg:px-8"
      >
        <Outlet />
      </main>

      <footer className="mt-12 bg-navy-950 text-navy-100">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-[1fr_auto_auto] sm:gap-16 sm:px-6 lg:px-8">
          <div>
            <MarketLogo inverted />
            <p className="mt-3 max-w-sm text-sm text-navy-200">{t('market.footerText')}</p>
            <SupportContact className="mt-4 text-sm text-navy-200" />
          </div>
          <FooterLinks
            title={t('market.buy')}
            links={[
              { to: '/market/search', label: t('market.allProducts') },
              { to: '/market/search?promo=1', label: t('market.promotions') },
              { to: '/market/shops', label: t('market.shops') },
              { to: '/market/orders', label: t('track.title') },
              { to: '/market/account', label: t('account.title') },
            ]}
          />
          <FooterLinks
            title={t('market.sell')}
            links={
              isMerchant
                ? [{ to: '/store', label: t('market.myWorkspace') }]
                : [
                    { to: '/', label: 'Caba Business' },
                    // Un compte d'acheteur suffit pour ouvrir un espace : pas besoin d'un second
                    ...(isAuthenticated
                      ? [{ to: '/workspace/select', label: t('market.openShop') }]
                      : [
                          { to: '/register', label: t('market.openShop') },
                          { to: '/login', label: t('market.merchantLogin') },
                        ]),
                  ]
            }
          />
        </div>
        <div className="flex items-center justify-center gap-3 border-t border-white/10 px-4 py-4 text-sm text-navy-300">
          <p>© {new Date().getFullYear()} Caba Market</p>
          <div className="sm:hidden">
            <ThemeToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}

function FooterLinks({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-3 space-y-1 text-sm">
        {links.map(({ to, label }) => (
          <li key={to}>
            <Link to={to} className="inline-flex min-h-8 items-center rounded hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
