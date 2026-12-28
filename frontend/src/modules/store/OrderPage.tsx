import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CaseBadge, CaseThread } from '../../shared/components/CaseThread';
import { DetailSection, Details } from '../../shared/components/Details';
import { Money } from '../../shared/components/Money';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { Thumbnail } from '../../shared/components/Thumbnail';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import {
  ORDER_BADGES,
  ORDER_PAYMENT_BADGES,
  useOrderedQuantity,
  useOrderStatus,
} from '../../shared/hooks/useOrderText';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Claim, MarketOrder } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { internationalPhone } from '../../shared/utils/phone';
import { EditParcel, OrderActions } from './OrderActions';
import { useOrder, useOrderActions } from './useOrders';

const MOMENT = { dateStyle: 'medium', timeStyle: 'short' } as const;

export function OrderPage() {
  const { id = '' } = useParams();
  const query = useOrder(id);
  usePageTitle('store.tab.orders');
  return <QueryView query={query}>{(order) => <OrderDetails order={order} />}</QueryView>;
}

function OrderDetails({ order }: { order: MarketOrder }) {
  const { t, formatDate } = useI18n();
  const can = usePermissions();
  const status = useOrderStatus();
  const isShort = order.items?.some(({ is_short }) => is_short);
  const claim = order.claim && <Complaint order={order} claim={order.claim} />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={t('order.title', { code: order.number })}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span className={ORDER_BADGES[order.status]}>
              {status(order.status, order.fulfilment)}
            </span>
            {formatDate(order.created_at, MOMENT)}
          </span>
        }
        back={{ to: '/store?tab=orders', label: t('orders.back') }}
        actions={can('manage_market_orders') && <OrderActions order={order} />}
      />
      {order.status === 'pending' &&
        (isShort ? (
          <Alert tone="error">{t('orders.short')}</Alert>
        ) : (
          order.expires_at && (
            <Alert tone="info">
              {t('orders.pendingNotice', { date: formatDate(order.expires_at, MOMENT) })}
            </Alert>
          )
        ))}
      {order.status_reason && (
        <Alert tone="warning">{t('track.reason', { label: order.status_reason })}</Alert>
      )}

      {order.claim?.status === 'open' && claim}
      <Items order={order} />
      <Buyer order={order} />
      {order.sale && <Payment order={order} sale={order.sale} />}
      {order.claim?.status !== 'open' && claim}
      <History order={order} />
    </div>
  );
}

/** Réclamation de l'acheteur. Un remboursement ou un retour s'enregistre dans la vente, pas ici. */
function Complaint({ order, claim }: { order: MarketOrder; claim: Claim }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { answerClaim } = useOrderActions(order.id);
  return (
    <DetailSection
      id="order-claim"
      title={t('claim.title')}
      actions={<CaseBadge status={claim.status} />}
    >
      <p className="font-medium">{t(`case.reason.${claim.reason}`)}</p>
      <CaseThread
        claim={claim}
        viewer="merchant"
        hint={t('claim.merchantHint')}
        onReply={can('manage_market_orders') ? answerClaim : undefined}
      />
    </DetailSection>
  );
}

function Items({ order }: { order: MarketOrder }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const quantity = useOrderedQuantity();

  return (
    <DetailSection id="order-items" title={t('order.items')}>
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {(order.items ?? []).map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-3 first:pt-0">
            <Thumbnail picture={item.image} />
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium">
                {item.product.name}
                {item.variant && ` · ${item.variant}`}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                <bdi>{item.product.code}</bdi> ·{' '}
                <bdi>
                  {quantity(item)} {amount(item.unit_price)}
                </bdi>
              </p>
              {item.is_short && (
                <p className="text-sm font-medium text-loss-700 dark:text-loss-400">
                  {t('orders.shortLine')}
                </p>
              )}
            </div>
            <span className="font-medium">
              <Money value={item.line_total} />
            </span>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
        <div className="flex justify-between gap-4">
          <dt className="text-neutral-600 dark:text-neutral-400">{t('order.deliveryFee')}</dt>
          <dd>
            {isZero(order.delivery_fee) ? t('order.free') : <Money value={order.delivery_fee} />}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-semibold">{t('order.total')}</dt>
          <dd className="text-lg font-semibold">
            <Money value={order.total} />
          </dd>
        </div>
      </dl>
    </DetailSection>
  );
}

function Buyer({ order }: { order: MarketOrder }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useMarketNames();
  const { contact_phone: phone, contact_email: email } = order;
  const whatsapp = internationalPhone(phone);
  const isDelivery = order.fulfilment === 'delivery';

  return (
    <DetailSection
      id="order-buyer"
      title={t('orders.buyer')}
      actions={
        <div className="flex min-w-0 flex-wrap gap-2">
          <Contact href={`tel:${phone.replace(/[^\d+]/g, '')}`} icon={<Phone />}>
            <bdi dir="ltr">{phone}</bdi>
          </Contact>
          {whatsapp && (
            <Contact href={`https://wa.me/${whatsapp}`} icon={<MessageCircle />} external>
              {t('orders.whatsapp')}
            </Contact>
          )}
          {email && (
            <Contact href={`mailto:${email}`} icon={<Mail />}>
              {email}
            </Contact>
          )}
        </div>
      }
    >
      <Details
        items={[
          {
            label: t('checkout.name'),
            value:
              order.customer && can('view_sales', 'manage_customers') ? (
                <Link to={`/customers/${order.customer.id}`} className="underline">
                  {order.contact_name}
                </Link>
              ) : (
                order.contact_name
              ),
          },
          {
            label: t('cart.receive'),
            value: t(`order.fulfilment.${order.fulfilment}`),
          },
          ...(isDelivery
            ? [
                {
                  label: t('checkout.deliveryAddress'),
                  value: [order.address, order.commune, names.wilaya(order.wilaya)]
                    .filter(Boolean)
                    .join(', '),
                  wide: true,
                },
              ]
            : []),
          ...(order.note ? [{ label: t('orders.note'), value: order.note, wide: true }] : []),
          ...(order.warehouse
            ? [{ label: t('orders.warehouse'), value: order.warehouse.name }]
            : []),
          ...(order.carrier || order.tracking_number || order.status === 'shipped'
            ? [
                {
                  label: t('order.parcel'),
                  value: (
                    <span className="flex flex-wrap items-center gap-3">
                      {order.carrier || order.tracking_number ? (
                        <bdi className="select-all">
                          {[order.carrier, order.tracking_number].filter(Boolean).join(' · ')}
                        </bdi>
                      ) : (
                        t('common.notSpecified')
                      )}
                      {order.status === 'shipped' && can('manage_market_orders') && (
                        <EditParcel order={order} />
                      )}
                    </span>
                  ),
                },
              ]
            : []),
        ]}
      />
    </DetailSection>
  );
}

/** L'argent est tenu dans la vente : paiements, retours et facture s'y enregistrent. */
function Payment({ order, sale }: { order: MarketOrder; sale: NonNullable<MarketOrder['sale']> }) {
  const { t } = useI18n();
  const can = usePermissions();
  return (
    <DetailSection
      id="order-payment"
      title={t('orders.payment')}
      actions={
        can('view_sales') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/sales/${sale.id}`}>
              {order.status === 'cancelled' ? t('orders.sale') : t('orders.collect')}
            </Link>
          </Button>
        )
      }
    >
      <Details
        items={[
          { label: t('orders.payment'), value: t(`order.method.${order.payment_method}`) },
          {
            label: t('common.status'),
            value: order.payment_status ? (
              <span className={ORDER_PAYMENT_BADGES[order.payment_status]}>
                {t(`order.payment.${order.payment_status}`)}
              </span>
            ) : (
              '—'
            ),
          },
          ...(order.status === 'cancelled'
            ? []
            : [{ label: t('orders.balance'), value: <Money value={sale.balance_due} ordinary /> }]),
          { label: t('orders.sale'), value: <bdi>{sale.code}</bdi> },
        ]}
      />
    </DetailSection>
  );
}

function History({ order }: { order: MarketOrder }) {
  const { t, formatDate } = useI18n();
  const status = useOrderStatus();
  return (
    <DetailSection id="order-history" title={t('order.history')}>
      <ol className="space-y-3">
        {(order.events ?? []).map(({ status: step, at, by, actor, reason }) => (
          <li key={`${step} ${at}`} className="text-sm">
            <span className="font-medium">{status(step, order.fulfilment)}</span>{' '}
            <span className="text-neutral-600 dark:text-neutral-400">
              {formatDate(at, MOMENT)} ·{' '}
              <bdi>{actor === 'merchant' ? (by ?? '—') : t(`orders.by.${actor}`)}</bdi>
            </span>
            {reason && <p className="text-neutral-600 dark:text-neutral-400">{reason}</p>}
          </li>
        ))}
      </ol>
    </DetailSection>
  );
}

function Contact({
  href,
  icon,
  external = false,
  children,
}: {
  href: string;
  icon: ReactNode;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      asChild
      variant="outline"
      size="sm"
      className="min-h-10 max-w-full break-all [&_svg]:h-4 [&_svg]:w-4"
    >
      <a href={href} {...(external && { target: '_blank', rel: 'noreferrer' })}>
        {icon}
        {children}
      </a>
    </Button>
  );
}
