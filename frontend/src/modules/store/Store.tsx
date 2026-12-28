import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, StoreIcon } from 'lucide-react';
import { storeApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Store as StoreData, StoreAction, StoreState } from '../../shared/types';
import { DeliveryRates } from './DeliveryRates';
import { Listings } from './Listings';
import { Orders } from './Orders';
import { StoreBadge } from './StoreBadges';
import { StoreForm } from './StoreForm';
import { StoreImages } from './StoreImages';
import { useStore, useStoreActions } from './useStore';

/** Boutique en ligne de l'espace : ce que les visiteurs de Caba Market en voient, et ses commandes. */
export function Store() {
  const { t } = useI18n();
  const query = useStore();
  usePageTitle('module.store');

  return (
    <QueryView query={query}>
      {(state) =>
        !state.is_included ? (
          <NotIncluded />
        ) : state.store ? (
          <OpenedStore state={state} store={state.store} />
        ) : (
          <FirstVisit state={state} title={t('module.store')} />
        )
      }
    </QueryView>
  );
}

function NotIncluded() {
  const { t } = useI18n();
  const can = usePermissions();
  return (
    <div className="space-y-6">
      <PageHeader title={t('module.store')} />
      <EmptyState
        title={t('store.notIncluded')}
        action={
          can('view_subscription') && (
            <Button asChild>
              <Link to="/subscriptions">{t('store.seePlans')}</Link>
            </Button>
          )
        }
      >
        {t('store.notIncludedHint')}
      </EmptyState>
    </div>
  );
}

function FirstVisit({ state, title }: { state: StoreState; title: string }) {
  const { t } = useI18n();
  const can = usePermissions();
  const [started, setStarted] = useState(false);
  if (started)
    return (
      <div className="max-w-3xl space-y-6">
        <PageHeader title={t('store.create')} subtitle={t('store.createHint')} />
        <StoreForm state={state} />
      </div>
    );
  return (
    <div className="space-y-6">
      <PageHeader title={title} />
      <EmptyState
        title={t('store.empty')}
        action={
          can('manage_store') && (
            <Button onClick={() => setStarted(true)}>
              <StoreIcon className="h-4 w-4" aria-hidden="true" />
              {t('store.create')}
            </Button>
          )
        }
      >
        {t('store.emptyHint')}
      </EmptyState>
    </div>
  );
}

function OpenedStore({ state, store }: { state: StoreState; store: StoreData }) {
  const { t } = useI18n();
  const can = usePermissions();
  const manages = can('manage_store');
  const address = `${window.location.origin}/market/shops/${store.slug}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast.success(t('store.copied'));
    } catch {
      // Copie refusée par le navigateur : l'adresse reste lisible et sélectionnable
      toast.error(t('store.copyFailed'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={store.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StoreBadge status={store.status} />
            <bdi className="min-w-0 break-all text-sm">{address.replace(/^https?:\/\//, '')}</bdi>
          </span>
        }
        actions={
          <>
            {store.is_open && state.market_open && (
              <Button asChild variant="outline">
                <Link to={`/market/shops/${store.slug}`}>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {t('store.visit')}
                </Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => void copy()}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              {t('store.copy')}
            </Button>
            {manages && <StatusActions store={store} />}
          </>
        }
      />
      <StoreNotices state={state} store={store} />
      <SectionTabs
        label={t('module.store')}
        sections={[
          {
            id: 'orders',
            label: t('store.tab.orders'),
            visible: can('view_market_orders'),
            content: <Orders />,
          },
          {
            id: 'listings',
            label: t('store.tab.listings'),
            visible: can('manage_listings'),
            content: <Listings />,
          },
          {
            id: 'settings',
            label: t('store.tab.settings'),
            visible: manages,
            content: (
              <div className="max-w-3xl space-y-6">
                <StoreImages store={store} />
                <StoreForm state={state} />
              </div>
            ),
          },
          {
            id: 'delivery',
            label: t('store.tab.delivery'),
            visible: manages,
            content: <DeliveryRates store={store} />,
          },
        ]}
      />
    </div>
  );
}

function StatusActions({ store }: { store: StoreData }) {
  const { t } = useI18n();
  const { act } = useStoreActions();
  const [busy, setBusy] = useState(false);
  const change = async (action: StoreAction) => {
    setBusy(true);
    if (await act((id) => storeApi.setStatus(id, action)))
      toast.success(t(`store.done.${action}`), { duration: 6000 });
    setBusy(false);
  };

  switch (store.status) {
    case 'draft':
      return (
        <Button
          loading={busy}
          disabled={store.missing.length > 0}
          onClick={() => void change('submit')}
        >
          {t('store.submit')}
        </Button>
      );
    case 'pending':
      return (
        <Button variant="outline" loading={busy} onClick={() => void change('withdraw')}>
          {t('store.withdraw')}
        </Button>
      );
    case 'active':
      return (
        <ConfirmButton
          trigger={<Button variant="outline">{t('store.close')}</Button>}
          question={t('store.closeQuestion')}
          consequence={t('store.closeHint')}
          confirmLabel={t('store.close')}
          onConfirm={() => change('close')}
        />
      );
    case 'closed':
      return (
        <Button loading={busy} onClick={() => void change('reopen')}>
          {t('store.reopen')}
        </Button>
      );
    case 'suspended':
      return null;
  }
}

/** Ce qui empêche les visiteurs de voir la boutique, dans l'ordre où il faut s'en occuper. */
function StoreNotices({ state, store }: { state: StoreState; store: StoreData }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 empty:hidden">
      {store.status === 'suspended' && (
        <Alert tone="error">
          {t('store.suspendedNotice', { label: store.status_reason ?? '' })}
        </Alert>
      )}
      {store.status === 'draft' && store.status_reason && (
        <Alert tone="warning">{t('store.sentBack', { label: store.status_reason })}</Alert>
      )}
      {store.status === 'draft' &&
        (store.missing.length > 0 ? (
          <Alert tone="info">
            <p>{t('store.missing')}</p>
            <ul className="mt-1 list-disc ps-5">
              {store.missing.map((gap) => (
                <li key={gap}>{t(`store.gap.${gap}`)}</li>
              ))}
            </ul>
          </Alert>
        ) : (
          <Alert tone="success">
            {t(state.needs_review ? 'store.readyReview' : 'store.readyOpen')}
          </Alert>
        ))}
      {store.status === 'pending' && <Alert tone="info">{t('store.pendingNotice')}</Alert>}
      {store.status === 'active' && !store.is_open && (
        <Alert tone="warning">{t('store.hiddenByPlan')}</Alert>
      )}
      {store.is_open && !state.market_open && <Alert tone="info">{t('store.marketClosed')}</Alert>}
    </div>
  );
}
