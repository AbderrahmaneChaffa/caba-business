import { usePWA } from '../../services/pwa/PWAContext';
import { Button } from './Button';
import { Download, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useState, useEffect } from 'react';

export function InstallPrompt() {
  const { isInstallable, installApp, isOnline } = usePWA();
  const [dismissed, setDismissed] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);

  // Check if prompt was dismissed before
  useEffect(() => {
    const dismissedPrompt = localStorage.getItem('pwa-install-dismissed');
    if (dismissedPrompt) {
      const dismissedTime = parseInt(dismissedPrompt, 10);
      // Re-show after 7 days
      if (Date.now() - dismissedTime < 7 * 24 * 60 * 60 * 1000) {
        setDismissed(true);
      }
    }
  }, []);

  // Show prompt after delay
  useEffect(() => {
    if (isInstallable && !dismissed && isOnline) {
      const timer = setTimeout(() => setShowPrompt(true), 30000); // 30 seconds
      return () => clearTimeout(timer);
    }
  }, [isInstallable, dismissed, isOnline]);

  if (!showPrompt || !isInstallable || dismissed || !isOnline) return null;

  const handleInstall = async () => {
    await installApp();
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setDismissed(true);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  return (
    <div
      className={clsx(
        'fixed bottom-4 left-4 right-4 sm:bottom-6 sm:left-auto sm:right-6 z-50 max-w-sm animate-slide-up',
        'pointer-events-auto'
      )}
      role="dialog"
      aria-label="Installer l'application"
    >
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-xl p-4">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
            <Download className="h-6 w-6 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-50">
              Installer Caba Business
            </h3>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Accédez à l'application plus rapidement depuis votre écran d'accueil.
            </p>
          </div>
          <button
            onClick={handleDismiss}
            className="flex-shrink-0 p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            aria-label="Fermer"
          >
            <X className="h-4 w-4 text-neutral-400" />
          </button>
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={handleDismiss}>
            Plus tard
          </Button>
          <Button size="sm" className="flex-1" onClick={handleInstall}>
            <Download className="h-4 w-4 mr-1.5" />
            Installer
          </Button>
        </div>
      </div>
    </div>
  );
}