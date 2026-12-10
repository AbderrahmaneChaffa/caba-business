import { usePWA } from '../../services/pwa/PWAContext';
import { WifiOff, Wifi } from 'lucide-react';
import { clsx } from 'clsx';

export function OfflineBanner({ isOnline }: { isOnline: boolean }) {
  if (isOnline) return null;

  return (
    <div
      className={clsx(
        'fixed top-0 left-0 right-0 z-50 bg-amber-600 text-white px-4 py-2 shadow-lg animate-slide-down',
        'border-b border-amber-500'
      )}
      role="alert"
      aria-live="assertive"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-3">
        <WifiOff className="h-5 w-5" />
        <p className="font-medium">
          Vous êtes hors ligne. Les modifications seront synchronisées lors de la reconnexion.
        </p>
      </div>
    </div>
  );
}