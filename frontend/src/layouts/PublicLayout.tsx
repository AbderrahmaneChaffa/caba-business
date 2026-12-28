import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { homeLabel, homeOf } from '../routes/home';
import { useAuth } from '../services/auth/AuthContext';
import { Button } from '../shared/components/Button';
import { LanguageSwitcher } from '../shared/components/LanguageSwitcher';
import { Logo } from '../shared/components/Logo';
import { PWAUpdateBanner } from '../shared/components/PWAUpdateBanner';
import { useFeatures } from '../shared/hooks/useFeatures';
import { useI18n } from '../shared/i18n/I18nProvider';
import type { MessageId } from '../shared/i18n/messages/fr';

const SECTIONS: { id: MessageId; href: string }[] = [
  { id: 'nav.home', href: '/#accueil' },
  { id: 'nav.features', href: '/#fonctionnalites' },
  { id: 'nav.pricing', href: '/#tarifs' },
];

function AccountLinks({
  onNavigate,
  stacked = false,
}: {
  onNavigate?: () => void;
  stacked?: boolean;
}) {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return (
      <Button asChild variant="accent" fullWidth={stacked}>
        <Link to={homeOf(user)} onClick={onNavigate}>
          {t(homeLabel(user))}
        </Link>
      </Button>
    );
  }
  return (
    <>
      <Button
        asChild
        variant="ghost"
        fullWidth={stacked}
        className="text-white hover:bg-white/10 dark:hover:bg-white/10"
      >
        <Link to="/login" onClick={onNavigate}>
          {t('nav.login')}
        </Link>
      </Button>
      <Button asChild variant="accent" fullWidth={stacked}>
        <Link to="/register" onClick={onNavigate}>
          {t('nav.register')}
        </Link>
      </Button>
    </>
  );
}

/** Mise en page des pages publiques. */
export function PublicLayout() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const marketIsOpen = useFeatures().online_store === 'available';
  const linkClass =
    'rounded-lg px-3 py-2.5 text-sm font-medium text-navy-100 transition-colors hover:text-white';

  return (
    <div className="min-h-screen bg-white dark:bg-neutral-950">
      <PWAUpdateBanner />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link to="/#accueil" onClick={close} className="me-auto flex rounded-lg lg:me-6">
            <Logo inverted />
          </Link>
          <nav aria-label={t('nav.main')} className="me-auto hidden items-center lg:flex">
            {SECTIONS.map(({ id, href }) => (
              <Link key={id} to={href} className={linkClass}>
                {t(id)}
              </Link>
            ))}
            {marketIsOpen && (
              <Link to="/market" className={linkClass}>
                Caba Market
              </Link>
            )}
          </nav>
          <LanguageSwitcher inverted />
          <div className="hidden items-center gap-2 lg:flex">
            <AccountLinks />
          </div>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="public-menu"
            aria-label={t(open ? 'common.close' : 'nav.openMenu')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10 lg:hidden"
          >
            {open ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
        {open && (
          <div id="public-menu" className="border-t border-white/10 px-4 pb-5 pt-2 lg:hidden">
            <nav aria-label={t('nav.main')} className="flex flex-col">
              {SECTIONS.map(({ id, href }) => (
                <Link key={id} to={href} onClick={close} className={linkClass}>
                  {t(id)}
                </Link>
              ))}
              {marketIsOpen && (
                <Link to="/market" onClick={close} className={linkClass}>
                  Caba Market
                </Link>
              )}
            </nav>
            <div className="mt-3 flex flex-col gap-2">
              <AccountLinks onNavigate={close} stacked />
            </div>
          </div>
        )}
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="bg-navy-950 text-navy-200">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-[1fr_auto_auto] sm:gap-16 sm:px-6">
          <div>
            <Logo inverted />
            <p className="mt-3 max-w-xs text-sm">{t('common.tagline')}</p>
          </div>
          <FooterLinks title={t('footer.product')} links={SECTIONS} />
          <FooterLinks
            title={t('footer.account')}
            links={[
              { id: 'nav.login', href: '/login' },
              { id: 'nav.register', href: '/register' },
            ]}
          />
        </div>
        <p className="border-t border-white/10 px-4 py-5 text-center text-sm text-navy-300">
          {t('footer.rights', { year: String(new Date().getFullYear()) })}
        </p>
      </footer>
    </div>
  );
}

function FooterLinks({
  title,
  links,
}: {
  title: string;
  links: { id: MessageId; href: string }[];
}) {
  const { t } = useI18n();
  return (
    <nav aria-label={title}>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-2 text-sm">
        {links.map(({ id, href }) => (
          <li key={id}>
            <Link to={href} className="inline-block py-1.5 hover:text-white hover:underline">
              {t(id)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
