import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../services/auth/AuthContext';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import { usePWA } from '../services/pwa/PWAContext';
import { Sidebar } from '../shared/components/Sidebar';
import { Header } from '../shared/components/Header';
import { MobileNav } from '../shared/components/MobileNav';
import { PWAUpdateBanner } from '../shared/components/PWAUpdateBanner';
import { OfflineBanner } from '../shared/components/OfflineBanner';
import { InstallPrompt } from '../shared/components/InstallPrompt';
import { useEffect, useState } from 'react';

export default function Layout() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { currentWorkspace, isLoading: workspaceLoading } = useWorkspace();
  const { needRefresh, offlineReady, isOnline } = usePWA();
  const location = useLocation();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Show loading while auth/workspace initializing
  if (authLoading || workspaceLoading || !mounted) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-500 border-t-transparent mx-auto mb-4" />
          <p className="text-neutral-500 dark:text-neutral-400">Chargement...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated (except for login page)
  if (!isAuthenticated && !['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'].includes(location.pathname)) {
    return <Outlet />;
  }

  // Redirect to workspace select if no workspace selected
  if (isAuthenticated && !currentWorkspace && location.pathname !== '/workspace/select') {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex">
      {/* PWA Banners */}
      <PWAUpdateBanner needRefresh={needRefresh} />
      <OfflineBanner isOnline={isOnline} />
      <InstallPrompt />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:w-64 lg:flex lg:flex-col">
        <Sidebar />
      </aside>

      {/* Main Content */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-sm border-b border-neutral-200 dark:border-neutral-700">
          <Header />
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile Navigation */}
      <MobileNav className="lg:hidden fixed bottom-0 left-0 right-0 z-50" />
    </div>
  );
}