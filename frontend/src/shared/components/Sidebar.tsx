import { Link } from 'react-router-dom';
import { ChevronsUpDown, LayoutDashboard, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';
import { OPEN_MODULES, UPCOMING_MODULES } from '../navigation';
import { SidebarLink, SidebarShell } from './SidebarShell';
import { SupportContact } from './SupportContact';

/** Navigation d'un espace de travail. */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const can = usePermissions();

  return (
    <SidebarShell
      home="/dashboard"
      navLabel={t('nav.main')}
      className="bg-navy-950"
      onNavigate={onNavigate}
      banner={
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
      }
    >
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
      {user?.is_super_admin && (
        <SidebarLink
          href="/admin"
          icon={ShieldCheck}
          label={t('admin.space')}
          onNavigate={onNavigate}
        />
      )}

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
      <SupportContact className="mt-6 px-3 text-xs text-navy-300" />
    </SidebarShell>
  );
}
