import { Outlet } from 'react-router-dom';
import {
  Banknote,
  Building2,
  ChartColumn,
  CreditCard,
  Megaphone,
  ScrollText,
  Server,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tags,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import { SidebarLink, SidebarShell } from '../shared/components/SidebarShell';
import { useI18n } from '../shared/i18n/I18nProvider';
import { AppFrame } from './Layout';

const LINKS = [
  { label: 'admin.overview', href: '/admin', icon: ChartColumn },
  { label: 'admin.users', href: '/admin/users', icon: UsersRound },
  { label: 'admin.workspaces', href: '/admin/workspaces', icon: Building2 },
  { label: 'admin.subscriptions', href: '/admin/subscriptions', icon: CreditCard },
  { label: 'admin.payments', href: '/admin/payments', icon: Banknote },
  { label: 'admin.plans', href: '/admin/plans', icon: Tags },
  { label: 'adminMarket.title', href: '/admin/market', icon: ShoppingBag },
  { label: 'admin.announcements', href: '/admin/announcements', icon: Megaphone },
  { label: 'admin.logs', href: '/admin/logs', icon: ScrollText },
  { label: 'admin.system', href: '/admin/system', icon: Server },
  { label: 'admin.settings', href: '/admin/settings', icon: Settings2 },
  { label: 'user.profile', href: '/admin/profile', icon: UserRound },
] as const;

function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const { workspaces } = useWorkspace();
  return (
    <SidebarShell
      home="/admin"
      navLabel={t('admin.nav')}
      className="bg-teal-950"
      onNavigate={onNavigate}
      banner={
        <p className="mx-3 mb-4 flex items-center gap-2.5 rounded-lg bg-teal-400/15 px-3 py-2.5 text-sm font-medium text-teal-100">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t('admin.space')}
        </p>
      }
    >
      {LINKS.map(({ label, href, icon }) => (
        <SidebarLink
          key={href}
          href={href}
          icon={icon}
          label={t(label)}
          exact={href === '/admin'}
          onNavigate={onNavigate}
        />
      ))}
      {workspaces.length > 0 && (
        <SidebarLink
          href="/workspace/select"
          icon={Store}
          label={t('admin.toWorkspaces')}
          onNavigate={onNavigate}
        />
      )}
    </SidebarShell>
  );
}

/** Mise en page de l'administration, séparée de celle des commerçants. */
export function AdminLayout() {
  const { t } = useI18n();
  return (
    <AppFrame sidebar={AdminSidebar} profileHref="/admin/profile" title={t('admin.space')}>
      <Outlet />
    </AppFrame>
  );
}
