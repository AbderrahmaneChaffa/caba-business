import { Outlet } from 'react-router-dom';
import { Header } from '../shared/components/Header';
import { InstallPrompt } from '../shared/components/InstallPrompt';
import { OfflineBanner } from '../shared/components/OfflineBanner';
import { PWAUpdateBanner } from '../shared/components/PWAUpdateBanner';
import { Sidebar } from '../shared/components/Sidebar';

/** Mise en page de l'application connectée. */
export default function Layout() {
  return (
    <div className="min-h-screen lg:ps-64">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 lg:block">
        <Sidebar />
      </aside>
      <PWAUpdateBanner />
      <OfflineBanner />
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Outlet />
      </main>
      <InstallPrompt />
    </div>
  );
}
