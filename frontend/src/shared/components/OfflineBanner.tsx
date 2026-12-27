import { WifiOff } from 'lucide-react';
import { usePWA } from '../../services/pwa/PWAContext';
import { useI18n } from '../i18n/I18nProvider';

export function OfflineBanner() {
  const { isOnline } = usePWA();
  const { t } = useI18n();
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-sm text-amber-900 dark:bg-amber-900 dark:text-amber-50"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t('offline.banner')}
    </div>
  );
}
