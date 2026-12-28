import { useState, type ReactNode } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../../services/auth/AuthContext';
import { useOffline } from '../../services/offline/OfflineContext';
import { useLogout } from '../hooks/useLogout';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MENU_CONTENT, MENU_ITEM } from './menuStyles';
import { MobileNav, type SidebarComponent } from './MobileNav';
import { Modal } from './Modal';
import { ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  /** Ce qui est ouvert : l'espace de travail ou l'administration. */
  title: ReactNode;
  sidebar: SidebarComponent;
  profileHref: string;
  /** Propre à l'espace de travail : ses notifications. */
  actions?: ReactNode;
}

export function Header({ title, sidebar, profileHref, actions }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-neutral-900 sm:px-6 lg:px-8">
      <MobileNav sidebar={sidebar} />
      <p dir="auto" className="min-w-0 flex-1 truncate font-medium rtl:text-right">
        {title}
      </p>
      {actions}
      <LanguageSwitcher />
      <ThemeToggle />
      <UserMenu profileHref={profileHref} />
    </header>
  );
}

function UserMenu({ profileHref }: { profileHref: string }) {
  const { t, isRTL } = useI18n();
  const { user } = useAuth();
  const { leaving, leave } = useLogout();
  const { pending } = useOffline();
  const [asking, setAsking] = useState(false);
  if (!user) return null;

  return (
    <>
      <DropdownMenu.Root dir={isRTL ? 'rtl' : 'ltr'} modal={false}>
        <DropdownMenu.Trigger
          aria-label={`${t('user.menu')} : ${user.name}`}
          disabled={leaving}
          className="flex h-10 items-center gap-2 rounded-lg px-1.5 transition-colors hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-900 dark:bg-teal-900 dark:text-teal-100"
          >
            {user.name.trim().charAt(0).toUpperCase()}
          </span>
          <span dir="auto" className="hidden max-w-40 truncate text-sm font-medium md:block">
            {user.name}
          </span>
          <ChevronDown className="hidden h-4 w-4 text-neutral-500 md:block" aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className={MENU_CONTENT}>
            <DropdownMenu.Label className="px-3 py-2">
              <span
                dir="auto"
                className="block max-w-56 truncate text-sm font-medium rtl:text-right"
              >
                {user.name}
              </span>
              <span
                dir="ltr"
                className="block max-w-56 truncate text-xs text-neutral-500 dark:text-neutral-400"
              >
                {user.email}
              </span>
            </DropdownMenu.Label>
            <DropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-700" />
            <DropdownMenu.Item asChild className={MENU_ITEM}>
              <Link to={profileHref}>
                <UserRound className="h-4 w-4" aria-hidden="true" />
                {t('user.profile')}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={() => (pending.length > 0 ? setAsking(true) : void leave())}
              className={MENU_ITEM}
            >
              <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              {t('user.logout')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {asking && (
        <Modal title={t('offline.logoutTitle')} onClose={() => setAsking(false)}>
          <p className="text-sm">{t('offline.logoutWarning', { count: pending.length })}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={leaving} onClick={() => void leave()}>
              {t('user.logout')}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
