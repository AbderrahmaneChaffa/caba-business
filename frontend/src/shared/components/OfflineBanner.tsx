import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { CloudUpload, WifiOff } from 'lucide-react';
import { useOffline } from '../../services/offline/OfflineContext';
import { usePWA } from '../../services/pwa/PWAContext';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';

/** État de la connexion et saisies qui attendent sur l'appareil. Visible sur toutes les pages. */
export function OfflineBanner() {
  const { isOnline } = usePWA();
  const { pending, isSyncing, report } = useOffline();
  const { t } = useI18n();
  const canEnter = usePermissions()('create_purchases', 'create_expenses');

  useEffect(() => {
    if (!report) return;
    if (report.sent > 0) toast.success(t('offline.sentCount', { count: report.sent }));
    if (report.blocked > 0)
      toast.error(t('offline.blockedCount', { count: report.blocked }), { duration: 10_000 });
  }, [report, t]);

  const waiting = pending.filter(({ state }) => state === 'waiting').length;
  const blocked = pending.length - waiting;
  // Connecté, une saisie part en un instant : seules celles qui attendent une décision se signalent
  if (isOnline && blocked === 0 && (waiting === 0 || isSyncing)) return null;
  const Icon = isOnline ? CloudUpload : WifiOff;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-2 text-sm text-amber-900 dark:bg-amber-900 dark:text-amber-50"
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {!isOnline && (
        <span>
          {t('offline.banner')} {canEnter && t('offline.bannerHint')}
        </span>
      )}
      {waiting > 0 && <span>{t('offline.waiting', { count: waiting })}</span>}
      {blocked > 0 && <span>{t('offline.blocked', { count: blocked })}</span>}
      {(canEnter || pending.length > 0) && (
        <Link to="/offline" className="font-medium underline underline-offset-2">
          {t('offline.open')}
        </Link>
      )}
    </div>
  );
}
