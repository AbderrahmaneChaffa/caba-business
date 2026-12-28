import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import { AccessBanner } from '../shared/components/AccessBanner';
import { Announcements } from '../shared/components/Announcements';
import { Header } from '../shared/components/Header';
import { InstallPrompt } from '../shared/components/InstallPrompt';
import type { SidebarComponent } from '../shared/components/MobileNav';
import { OfflineBanner } from '../shared/components/OfflineBanner';
import { PWAUpdateBanner } from '../shared/components/PWAUpdateBanner';
import { Sidebar } from '../shared/components/Sidebar';
import { useI18n } from '../shared/i18n/I18nProvider';

interface AppFrameProps {
  title: ReactNode;
  sidebar: SidebarComponent;
  profileHref: string;
  children: ReactNode;
}

/** Colonne, en-tête et contenu, communs aux espaces des commerçants et à l'administration. */
export function AppFrame({ title, sidebar: Navigation, profileHref, children }: AppFrameProps) {
  return (
    <div className="min-h-screen lg:ps-64">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 lg:block">
        <Navigation />
      </aside>
      <PWAUpdateBanner />
      <OfflineBanner />
      <Header title={title} sidebar={Navigation} profileHref={profileHref} />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      <InstallPrompt />
    </div>
  );
}

/** Mise en page d'un espace de travail. */
export default function Layout() {
  const { t } = useI18n();
  const { currentWorkspace } = useWorkspace();
  return (
    <AppFrame
      sidebar={Sidebar}
      profileHref="/profile"
      title={
        <>
          <span className="sr-only">{t('workspace.current')} : </span>
          {currentWorkspace?.name}
        </>
      }
    >
      <AccessBanner />
      <Announcements />
      <Outlet />
    </AppFrame>
  );
}
