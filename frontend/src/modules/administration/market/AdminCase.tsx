import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adminMarketApi } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { Button } from '../../../shared/components/Button';
import { CaseBadge, CaseThread } from '../../../shared/components/CaseThread';
import { DetailSection, Details } from '../../../shared/components/Details';
import { PageHeader } from '../../../shared/components/PageHeader';
import { QueryView } from '../../../shared/components/QueryView';
import { ReasonModal } from '../../../shared/components/ReasonModal';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import {
  ORDER_BADGES,
  ORDER_PAYMENT_BADGES,
  useOrderStatus,
} from '../../../shared/hooks/useOrderText';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminCaseDetails } from '../../../shared/types';
import { ListingBadge } from '../../store/StoreBadges';
import { useMarketItem, useMarketWrite } from '../adminQueries';

const MOMENT = { dateStyle: 'medium', timeStyle: 'short' } as const;

/** Signalement, lu par l'administration seule, ou réclamation, lue aussi par l'acheteur et la boutique. */
export function AdminCase() {
  const { t, formatDate } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('adminMarket.case');
  const query = useMarketItem(['case', id], () => adminMarketApi.case(id));

  return (
    <QueryView query={query}>
      {(item) => (
        <div className="max-w-4xl space-y-6">
          <PageHeader
            back={{ to: '/admin/market?tab=cases', label: t('adminMarket.tab.cases') }}
            title={t(`case.reason.${item.reason}`)}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                <CaseBadge status={item.status} />
                {t(`adminMarket.${item.kind}From`, { date: formatDate(item.created_at, MOMENT) })}
              </span>
            }
            actions={item.status === 'open' && <Closing item={item} />}
          />
          {item.kind === 'claim' ? <ClaimSide item={item} /> : <ReportSide item={item} />}
        </div>
      )}
    </QueryView>
  );
}

const ENDINGS = { resolved: 'adminMarket.resolve', dismissed: 'adminMarket.dismiss' } as const;

function Closing({ item }: { item: AdminCaseDetails }) {
  const { t } = useI18n();
  const save = useMarketWrite();
  const [ending, setEnding] = useState<keyof typeof ENDINGS | null>(null);
  return (
    <>
      <Button onClick={() => setEnding('resolved')}>{t(ENDINGS.resolved)}</Button>
      <Button variant="outline" onClick={() => setEnding('dismissed')}>
        {t(ENDINGS.dismissed)}
      </Button>
      {ending && (
        <ReasonModal
          title={t('adminMarket.closeTitle', { name: item.subject })}
          hint={t(
            item.kind === 'claim' ? 'adminMarket.closeClaimHint' : 'adminMarket.closeReportHint'
          )}
          confirmLabel={t(ENDINGS[ending])}
          variant="primary"
          onConfirm={async (reason) => {
            await save(['case', item.id], adminMarketApi.closeCase(item.id, ending, reason));
            toast.success(t('adminMarket.caseClosed'));
          }}
          onClose={() => setEnding(null)}
        />
      )}
    </>
  );
}

const StoreLink = ({ store }: Pick<AdminCaseDetails, 'store'>) => (
  <Link to={`/admin/market/stores/${store.id}`} className="underline">
    <bdi>{store.name}</bdi>
  </Link>
);

function ReportSide({ item }: { item: AdminCaseDetails }) {
  const { t } = useI18n();
  return (
    <DetailSection id="report" title={t('adminMarket.kind.report')}>
      <p dir="auto" className="max-w-prose whitespace-pre-line break-words rtl:text-right">
        {item.message ?? t('adminMarket.noMessage')}
      </p>
      <Details
        items={[
          ...(item.listing
            ? [
                {
                  label: t('adminMarket.listing'),
                  value: (
                    <span className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/market/listings/${item.listing.id}`} className="underline">
                        <bdi>{item.listing.title}</bdi>
                      </Link>
                      <ListingBadge status={item.listing.status} />
                    </span>
                  ),
                },
              ]
            : []),
          { label: t('adminMarket.store'), value: <StoreLink store={item.store} /> },
        ]}
      />
      {item.decision && (
        <Alert tone={item.status === 'resolved' ? 'success' : 'info'}>
          <strong className="font-semibold">{t('adminMarket.decision')}</strong>
          <p dir="auto" className="whitespace-pre-line break-words rtl:text-right">
            {item.decision}
          </p>
        </Alert>
      )}
    </DetailSection>
  );
}

function ClaimSide({ item }: { item: AdminCaseDetails }) {
  const { t } = useI18n();
  const save = useMarketWrite();
  const { order } = item;
  return (
    <>
      <DetailSection id="claim" title={t('case.thread')}>
        <CaseThread
          claim={item}
          viewer="platform"
          hint={t('adminMarket.platformHint')}
          onReply={(message) =>
            save(['case', item.id], adminMarketApi.answerCase(item.id, message))
          }
        />
      </DetailSection>
      {order && (
        <>
          <Buyer order={order} />
          <DisputedOrder order={order} store={item.store} />
        </>
      )}
    </>
  );
}

type Disputed = NonNullable<AdminCaseDetails['order']>;

const Phone = ({ children }: { children: string }) => (
  <a href={`tel:${children.replace(/[^\d+]/g, '')}`} className="underline">
    <bdi dir="ltr">{children}</bdi>
  </a>
);

function Buyer({ order }: { order: Disputed }) {
  const { t } = useI18n();
  const { wilaya } = useMarketNames();
  return (
    <DetailSection id="buyer" title={t('adminMarket.buyer')}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('adminMarket.buyerPrivacy')}
      </p>
      <Details
        items={[
          { label: t('checkout.name'), value: order.contact_name },
          { label: t('checkout.phone'), value: <Phone>{order.contact_phone}</Phone> },
          {
            label: t('auth.email'),
            value: order.contact_email && (
              <a href={`mailto:${order.contact_email}`} className="break-all underline">
                {order.contact_email}
              </a>
            ),
          },
          {
            label: t('adminMarket.receiving'),
            value: [t(`order.fulfilment.${order.fulfilment}`), wilaya(order.wilaya)]
              .filter(Boolean)
              .join(' · '),
          },
        ]}
      />
    </DetailSection>
  );
}

function DisputedOrder({ order, store }: { order: Disputed; store: AdminCaseDetails['store'] }) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const status = useOrderStatus();
  const parcel = [order.carrier, order.tracking_number].filter(Boolean).join(' · ');
  const rows: { label: string; value: ReactNode }[] = [
    { label: t('adminMarket.store'), value: <StoreLink store={store} /> },
    {
      label: t('adminMarket.contact'),
      value: store.phone && <Phone>{store.phone}</Phone>,
    },
    {
      label: t('orders.payment'),
      value: (
        <span className="flex flex-wrap items-center gap-2">
          {t(`order.method.${order.payment_method}`)}
          {order.payment_status && (
            <span className={ORDER_PAYMENT_BADGES[order.payment_status]}>
              {t(`order.payment.${order.payment_status}`)}
            </span>
          )}
        </span>
      ),
    },
    ...(parcel ? [{ label: t('order.parcel'), value: <bdi>{parcel}</bdi> }] : []),
    ...(order.status_reason ? [{ label: t('common.reason'), value: order.status_reason }] : []),
  ];

  return (
    <DetailSection
      id="order"
      title={t('order.title', { code: order.number })}
      actions={
        <span className={ORDER_BADGES[order.status]}>{status(order.status, order.fulfilment)}</span>
      }
    >
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {order.items.map((item, index) => (
          <li key={index} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
            <span className="min-w-0 break-words">
              {item.quantity} × <bdi>{[item.title, item.variant].filter(Boolean).join(' · ')}</bdi>
            </span>
            <span className="whitespace-nowrap tabular-nums">{amount(item.line_total)}</span>
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-4 py-2.5 font-semibold">
          <span>{t('order.total')}</span>
          <span className="whitespace-nowrap tabular-nums">{amount(order.total)}</span>
        </li>
      </ul>
      <Details items={rows} />
      <ol aria-label={t('order.history')} className="space-y-1 text-sm">
        {order.events.map(({ status: step, actor, at }) => (
          <li key={`${step} ${at}`}>
            <span className="font-medium">{status(step, order.fulfilment)}</span>{' '}
            <span className="text-neutral-600 dark:text-neutral-400">
              {formatDate(at, MOMENT)} ·{' '}
              {actor === 'merchant' ? t('case.author.merchant') : t(`orders.by.${actor}`)}
            </span>
          </li>
        ))}
      </ol>
    </DetailSection>
  );
}
