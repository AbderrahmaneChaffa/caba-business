import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import type { LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { Logo } from './Logo';

interface SidebarLinkProps {
  href: string;
  icon: LucideIcon;
  label: string;
  /** Actif seulement à cette adresse exacte, pas sur les pages qu'elle contient. */
  exact?: boolean;
  /** Précision courte à côté du nom : « Bientôt », nombre en attente… */
  note?: string | undefined;
  onNavigate?: (() => void) | undefined;
}

export function SidebarLink({
  href,
  icon: Icon,
  label,
  exact = false,
  note,
  onNavigate,
}: SidebarLinkProps) {
  return (
    <NavLink
      to={href}
      end={exact}
      onClick={() => onNavigate?.()}
      className={({ isActive }) =>
        clsx(
          'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
          isActive ? 'bg-white/10 text-white' : 'text-navy-100 hover:bg-white/5 hover:text-white'
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
      {note && (
        <span className="ms-auto rounded-full bg-white/10 px-2 py-0.5 text-xs font-normal text-navy-100">
          {note}
        </span>
      )}
    </NavLink>
  );
}

interface SidebarShellProps {
  home: string;
  navLabel: string;
  /** Bloc sous le logo : l'espace ouvert. */
  banner: ReactNode;
  /** Couleur de fond, qui distingue l'administration de l'espace d'un commerçant. */
  className: string;
  onNavigate?: (() => void) | undefined;
  children: ReactNode;
}

/** Colonne de navigation : fixe sur ordinateur, dans un tiroir sur téléphone. */
export function SidebarShell({
  home,
  navLabel,
  banner,
  className,
  onNavigate,
  children,
}: SidebarShellProps) {
  const { t, formatDate } = useI18n();
  return (
    <div className={clsx('flex h-full flex-col text-white', className)}>
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link to={home} onClick={onNavigate} className="flex rounded-lg">
          <Logo inverted />
        </Link>
      </div>
      {banner}
      <nav aria-label={navLabel} className="flex-1 overflow-y-auto px-3 pb-6">
        {children}
        <p className="mt-6 px-3 text-xs text-navy-300">
          {t('common.version', {
            number: __APP_VERSION__,
            date: formatDate(__BUILT_AT__, { dateStyle: 'short', timeStyle: 'short' }),
          })}
        </p>
      </nav>
    </div>
  );
}
