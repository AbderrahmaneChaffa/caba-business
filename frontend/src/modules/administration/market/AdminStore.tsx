import { Link, useParams } from 'react-router-dom';
import { adminMarketApi } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { DetailSection, Details } from '../../../shared/components/Details';
import { PageHeader } from '../../../shared/components/PageHeader';
import { QueryView } from '../../../shared/components/QueryView';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { ORDER_BADGES } from '../../../shared/hooks/useOrderText';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type {
  AdminStoreAction,
  AdminStoreDetails,
  ListingStatus,
  OrderStatus,
  StoreStatus,
} from '../../../shared/types';
import { ListingBadge, StoreBadge } from '../../store/StoreBadges';
import { useMarketItem, useMarketWrite } from '../adminQueries';
import { Decisions, type Decision } from './Decisions';
import { History } from './History';

const CHOICES: Record<AdminStoreAction, Decision<StoreStatus>> = {
  approve: {
    from: ['pending'],
    label: 'adminMarket.approve',
    title: 'adminMarket.approveStoreQuestion',
    hint: 'adminMarket.approveStoreHint',
    kind: 'grants',
  },
  send_back: {
    from: ['pending'],
    label: 'adminMarket.send_back',
    title: 'adminMarket.send_backTitle',
    hint: 'adminMarket.send_backHint',
    kind: 'takes',
  },
  suspend: {
    from: ['pending', 'active', 'closed'],
    label: 'adminMarket.suspend',
    title: 'adminMarket.suspendTitle',
    hint: 'adminMarket.suspendHint',
    kind: 'takes',
  },
  restore: {
    from: ['suspended'],
    label: 'adminMarket.restore',
    title: 'adminMarket.restoreTitle',
    hint: 'adminMarket.restoreHint',
    kind: 'returns',
  },
};

export function AdminStore() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('adminMarket.store');
  const query = useMarketItem(['store', id], () => adminMarketApi.store(id));
  const save = useMarketWrite();

  return (
    <QueryView query={query}>
      {(store) => (
        <div className="space-y-6">
          <PageHeader
            back={{ to: '/admin/market?tab=stores', label: t('adminMarket.tab.stores') }}
            title={store.name}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                <StoreBadge status={store.status} />
                {store.workspace && (
                  <Link to={`/admin/workspaces/${store.workspace.id}`} className="underline">
                    <bdi>{store.workspace.name}</bdi>
                  </Link>
                )}
              </span>
            }
            actions={
              <Decisions
                name={store.name}
                status={store.status}
                choices={CHOICES}
                onDecide={(action, reason) =>
                  save(['store', id], adminMarketApi.decideStore(id, action, reason))
                }
              />
            }
          />
          <Warnings store={store} />
          <Activity store={store} />
          <PublicSide store={store} />
          <History cases={store.cases} logs={store.logs} />
        </div>
      )}
    </QueryView>
  );
}

function Warnings({ store }: { store: AdminStoreDetails }) {
  const { t } = useI18n();
  return (
    <>
      {store.status_reason && (
        <Alert tone="warning">
          {t('common.reason')} : <bdi>{store.status_reason}</bdi>
        </Alert>
      )}
      {store.is_blocked && <Alert tone="warning">{t('adminMarket.storeBlocked')}</Alert>}
      {store.missing.length > 0 && (
        <Alert tone="warning">
          {t('adminMarket.storeIncomplete', {
            label: store.missing.map((gap) => t(`store.gap.${gap}`)).join(', '),
          })}
        </Alert>
      )}
    </>
  );
}

function Activity({ store }: { store: AdminStoreDetails }) {
  const { t, formatDate, formatNumber } = useI18n();
  const listings = Object.entries(store.listings) as [ListingStatus, number][];
  const orders = Object.entries(store.orders.by_status) as [OrderStatus, number][];
  const seeLink = 'inline-block rounded py-1 text-sm underline underline-offset-2';

  return (
    <DetailSection id="store-activity" title={t('adminMarket.activity')}>
      <Details
        items={[
          {
            label: t('adminMarket.tab.listings'),
            value: listings.length > 0 && (
              <>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {listings.map(([status, count]) => (
                    <span key={status} className="inline-flex items-center gap-1.5 tabular-nums">
                      <ListingBadge status={status} /> {formatNumber(count)}
                    </span>
                  ))}
                </span>
                <Link to={`/admin/market?tab=listings&store=${store.id}`} className={seeLink}>
                  {t('adminMarket.seeListings')}
                </Link>
              </>
            ),
          },
          {
            label: t('adminMarket.ordersOver', { count: store.orders.days }),
            value: orders.length > 0 && (
              <>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {orders.map(([status, count]) => (
                    <span key={status} className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className={ORDER_BADGES[status]}>{t(`order.status.${status}`)}</span>{' '}
                      {formatNumber(count)}
                    </span>
                  ))}
                </span>
                <Link to={`/admin/market?tab=orders&store=${store.id}`} className={seeLink}>
                  {t('adminMarket.seeOrders')}
                </Link>
              </>
            ),
          },
          {
            label: t('adminMarket.openedOn'),
            value: store.opened_at && formatDate(store.opened_at, { dateStyle: 'medium' }),
          },
        ]}
      />
    </DetailSection>
  );
}

function PublicSide({ store }: { store: AdminStoreDetails }) {
  const { t } = useI18n();
  const { wilaya } = useMarketNames();
  return (
    <DetailSection
      id="store-public"
      title={t('adminMarket.publicInfo')}
      actions={
        store.is_open && (
          <a
            href={`/market/shops/${store.slug}`}
            target="_blank"
            rel="noreferrer"
            className="rounded py-1 text-sm underline underline-offset-2"
          >
            {t('adminMarket.seePublic')}
          </a>
        )
      }
    >
      {(store.banner || store.logo) && (
        <div className="flex flex-wrap items-center gap-4">
          {[store.logo, store.banner].map(
            (picture) =>
              picture && (
                <a key={picture.url} href={picture.url} target="_blank" rel="noreferrer">
                  <img
                    src={picture.url}
                    alt={t(picture === store.logo ? 'store.logo' : 'store.banner')}
                    className="h-20 max-w-full rounded-lg bg-neutral-100 object-cover dark:bg-neutral-800"
                  />
                </a>
              )
          )}
        </div>
      )}
      <Details
        items={[
          { label: t('store.headline'), value: store.headline, wide: true },
          { label: t('store.about'), value: store.description, wide: true },
          {
            label: t('adminMarket.contact'),
            value: [store.phone, store.whatsapp, store.email]
              .filter((value, index, all) => value && all.indexOf(value) === index)
              .map((value) => (
                <bdi key={value} dir="ltr" className="me-4 inline-block break-all">
                  {value}
                </bdi>
              )),
          },
          {
            label: t('common.address'),
            value: [store.address, store.commune, wilaya(store.wilaya)].filter(Boolean).join(', '),
          },
          {
            label: t('adminMarket.receiving'),
            value: [
              store.delivery_enabled && t('order.fulfilment.delivery'),
              store.pickup_enabled && t('order.fulfilment.pickup'),
            ]
              .filter(Boolean)
              .join(', '),
          },
          { label: t('adminMarket.legalName'), value: store.legal_name },
          { label: t('adminMarket.registry'), value: store.registry_number },
          { label: t('adminMarket.taxNumber'), value: store.tax_number },
        ]}
      />
    </DetailSection>
  );
}
