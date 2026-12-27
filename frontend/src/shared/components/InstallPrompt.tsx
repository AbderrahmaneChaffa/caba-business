import { useEffect, useState } from 'react';
import { usePWA } from '../../services/pwa/PWAContext';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';

const STORAGE_KEY = 'pwa-install-dismissed';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const DELAY_MS = 30_000;

/** Propose l'installation 30 s après l'arrivée, puis se tait 7 jours en cas de refus. */
export function InstallPrompt() {
  const { isInstallable, installApp } = usePWA();
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const dismissedAt = Number(localStorage.getItem(STORAGE_KEY) ?? 0);
    if (!isInstallable || Date.now() - dismissedAt < SNOOZE_MS) return;
    const timer = setTimeout(() => setVisible(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, [isInstallable]);

  if (!visible || !isInstallable) return null;

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label={t('pwa.install')}
      className="card fixed inset-x-4 bottom-4 z-40 p-4 sm:start-auto sm:w-80"
    >
      <p className="text-sm font-medium">{t('pwa.install')}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => void installApp().then(() => setVisible(false))}>
          {t('pwa.installAction')}
        </Button>
        <Button size="sm" variant="ghost" onClick={dismiss}>
          {t('pwa.later')}
        </Button>
      </div>
    </div>
  );
}
