import { Link, Outlet } from 'react-router-dom';
import { LanguageSwitcher } from '../shared/components/LanguageSwitcher';
import { Logo } from '../shared/components/Logo';
import { SupportContact } from '../shared/components/SupportContact';
import { useI18n } from '../shared/i18n/I18nProvider';

/** Mise en page des écrans de compte : présentation à côté du formulaire, masquée sur mobile. */
export function AuthLayout() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-screen bg-white dark:bg-neutral-950 lg:grid-cols-[5fr_7fr]">
      <aside className="hidden flex-col justify-between bg-navy-950 p-10 text-white lg:flex xl:p-14">
        <Link to="/" className="flex self-start rounded-lg">
          <Logo inverted />
        </Link>
        <div className="max-w-md">
          <p className="text-balance text-3xl font-semibold leading-tight tracking-tight rtl:tracking-normal">
            {t('auth.sideTitle')}
          </p>
          <p className="mt-4 text-navy-200">{t('auth.sideText')}</p>
        </div>
        <Link to="/" className="self-start text-sm text-navy-200 hover:text-white hover:underline">
          {t('common.backToHome')}
        </Link>
      </aside>

      <div className="flex flex-col">
        <header className="flex h-16 items-center justify-between px-4 sm:px-8 lg:justify-end">
          <Link to="/" className="flex rounded-lg lg:hidden">
            <Logo />
          </Link>
          <LanguageSwitcher />
        </header>
        <main className="flex flex-1 items-center px-4 pb-16 pt-6 sm:px-8">
          <div className="mx-auto w-full max-w-md">
            <Outlet />
            <SupportContact className="mt-10 text-sm text-neutral-600 dark:text-neutral-400" />
          </div>
        </main>
      </div>
    </div>
  );
}
