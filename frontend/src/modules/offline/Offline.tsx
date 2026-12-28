import { Link } from 'react-router-dom';
import { Plus, Send } from 'lucide-react';
import { useOffline } from '../../services/offline/OfflineContext';
import { usePWA } from '../../services/pwa/PWAContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { useOfflineLists } from '../../shared/hooks/useOfflineLists';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { RECENT_PRODUCTS } from '../../services/api';
import { DraftCard } from './DraftCard';

/** Saisies gardées sur cet appareil, et ce qu'il faut pour en faire d'autres sans connexion. */
export function Offline() {
  const { t, formatDate } = useI18n();
  const can = usePermissions();
  const { isOnline, isInstallable, installApp } = usePWA();
  const { drafts, pending, isSyncing, sync } = useOffline();
  const { isPersonal, keptAt } = useOfflineLists();
  usePageTitle('module.offline');

  const sent = drafts.filter(({ state }) => state === 'sent').reverse();
  const canSend = isOnline && pending.some(({ state }) => state === 'waiting');
  const actions = (
    <>
      {can('create_purchases') && (
        <Button asChild variant="outline">
          <Link to="/purchases/new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('purchase.new')}
          </Link>
        </Button>
      )}
      {can('create_expenses') && (
        <Button asChild variant="outline">
          <Link to="/expenses/new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('expense.new')}
          </Link>
        </Button>
      )}
    </>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t('module.offline')} subtitle={t('offline.subtitle')} actions={actions} />
      <Alert tone={!isPersonal ? 'warning' : keptAt ? 'success' : 'info'}>
        {!isPersonal ? (
          t('offline.needsRemember')
        ) : keptAt ? (
          <>
            <p className="font-medium">
              {t('offline.ready', {
                date: formatDate(new Date(keptAt).toISOString(), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </p>
            <p className="mt-1">{t('offline.whatIsKept', { count: RECENT_PRODUCTS })}</p>
          </>
        ) : (
          t(isOnline ? 'offline.preparing' : 'offline.notReady')
        )}
      </Alert>

      <section aria-labelledby="offline-pending" className="space-y-3">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
          <h2 id="offline-pending" className="font-semibold">
            {t('offline.toSend')}
          </h2>
          {canSend && (
            <Button loading={isSyncing} onClick={() => void sync()}>
              <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              {t('offline.sendNow')}
            </Button>
          )}
        </div>
        {pending.length === 0 ? (
          <EmptyState title={t('offline.nothing')}>{t('offline.nothingHint')}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {pending.map((draft) => (
              <DraftCard key={draft.id} draft={draft} />
            ))}
          </ul>
        )}
      </section>

      {sent.length > 0 && (
        <section aria-labelledby="offline-sent" className="space-y-3">
          <h2 id="offline-sent" className="font-semibold">
            {t('offline.sentLately')}
          </h2>
          <ul className="space-y-3">
            {sent.map((draft) => (
              <DraftCard key={draft.id} draft={draft} />
            ))}
          </ul>
        </section>
      )}

      <DetailSection id="offline-install" title={t('offline.install')}>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('offline.installHint')}</p>
        {isInstallable && (
          <Button className="mt-4" onClick={() => void installApp()}>
            {t('pwa.installAction')}
          </Button>
        )}
      </DetailSection>
    </div>
  );
}
