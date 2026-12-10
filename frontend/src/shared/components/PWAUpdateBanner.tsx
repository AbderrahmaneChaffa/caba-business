import { usePWA } from '../../services/pwa/PWAContext';
import { Button } from './Button';
import { RefreshCw, X } from 'lucide-react';
import { clsx } from 'clsx';

export function PWAUpdateBanner({ needRefresh }: { needRefresh: boolean }) {
  const { updateApp } = usePWA();

  if (!needRefresh) return null;

  return (
    <div
      className={clsx(
        'fixed top-0 left-0 right-0 z-50 bg-teal-600 text-white px-4 py-3 shadow-lg animate-slide-down',
        'border-b border-teal-500'
      )}
      role="alert"
      aria-live="polite"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <div>
            <p className="font-medium">Nouvelle version disponible</p>
            <p className="text-sm opacity-90">Cliquez pour actualiser l'application</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={updateApp}
            className="bg-white/20 hover:bg-white/30 text-white border-white/30"
          >
            Actualiser
          </Button>
          <button
            onClick={() => window.location.reload()}
            className="p-2 rounded-lg hover:bg-white/20 transition-colors"
            aria-label="Ignorer et recharger plus tard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}