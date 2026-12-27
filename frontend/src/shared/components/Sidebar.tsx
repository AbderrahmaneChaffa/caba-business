import { Link, NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import { ChevronsUpDown, LayoutDashboard, UserRound, type LucideIcon } from 'lucide-react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';
import { OPEN_MODULES, UPCOMING_MODULES } from '../navigation';
import { Logo } from './Logo';

interface SidebarLinkProps {
  href: string;
  icon: LucideIcon;
  label: string;
  muted?: boolean;
  onNavigate?: (() => void) | undefined;
}

function SidebarLink({ href, icon: Icon, label, muted = false, onNavigate }: SidebarLinkProps) {
  return (
    <NavLink
      to={href}
      onClick={() => onNavigate?.()}
      className={({ isActive }) =>
        clsx(
          'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
          isActive
            ? 'bg-white/10 text-white'
            : muted
              ? 'text-navy-300 hover:bg-white/5 hover:text-white'
              : 'text-navy-100 hover:bg-white/5 hover:text-white'
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
    </NavLink>
  );
}

/** Navigation de l'application, utilisée en colonne fixe (bureau) et dans le tiroir (mobile). */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t, formatDate } = useI18n();
  const { currentWorkspace } = useWorkspace();
  const can = usePermissions();

  return (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link to="/dashboard" onClick={onNavigate} className="flex rounded-lg">
          <Logo inverted />
        </Link>
      </div>

      <Link
        to="/workspace/select"
        onClick={onNavigate}
        className="mx-3 mb-4 flex items-center gap-3 rounded-lg border border-white/10 px-3 py-2.5 transition-colors hover:bg-white/5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-navy-300">{t('workspace.current')}</span>
          <span className="block truncate text-sm font-medium">{currentWorkspace?.name}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-navy-300" aria-hidden="true" />
      </Link>

      <nav aria-label={t('nav.main')} className="flex-1 overflow-y-auto px-3 pb-6">
        <SidebarLink
          href="/dashboard"
          icon={LayoutDashboard}
          label={t('nav.dashboard')}
          onNavigate={onNavigate}
        />
        {OPEN_MODULES.filter(({ permissions }) => !permissions || can(...permissions)).map(
          ({ href, icon, label }) => (
            <SidebarLink
              key={href}
              href={href}
              icon={icon}
              label={t(label)}
              onNavigate={onNavigate}
            />
          )
        )}
        <SidebarLink
          href="/profile"
          icon={UserRound}
          label={t('user.profile')}
          onNavigate={onNavigate}
        />

        <h2 id="upcoming-modules" className="mb-1 mt-6 px-3 text-xs font-medium text-amber-200">
          {t('common.soon')}
        </h2>
        <ul aria-labelledby="upcoming-modules">
          {UPCOMING_MODULES.map(({ href, icon, label }) => (
            <li key={href}>
              <SidebarLink href={href} icon={icon} label={t(label)} muted onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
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
