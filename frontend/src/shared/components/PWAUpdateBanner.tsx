import { usePWA } from '../../services/pwa/PWAContext';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';

export function PWAUpdateBanner() {
  const { needRefresh, updateApp } = usePWA();
  const { t } = useI18n();
  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-3 bg-navy-900 px-4 py-2 text-sm text-white"
    >
      {t('pwa.update')}
      <Button variant="accent" size="sm" onClick={updateApp}>
        {t('pwa.reload')}
      </Button>
    </div>
  );
}
