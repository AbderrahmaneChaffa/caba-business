import { useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Mail, MessageCircle, Phone } from 'lucide-react';
import { marketAccountApi, marketApi, queryKeys, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { QueryView } from '../../shared/components/QueryView';
import { Thumbnail } from '../../shared/components/Thumbnail';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import {
  ORDER_BADGES,
  ORDER_PAYMENT_BADGES,
  useOrderedQuantity,
  useOrderStatus,
} from '../../shared/hooks/useOrderText';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TrackedOrder } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { internationalPhone } from '../../shared/utils/phone';
import { FindOrder } from './FindOrder';
import { OpenClaim, OrderClaim } from './OrderClaim';
import { OrderSteps } from './OrderSteps';
import { useMarketTitle } from './useMarket';

const MOMENT = { dateStyle: 'medium', timeStyle: 'short' } as const;

/**
 * Suivi d'une commande. La clé est après le « # » de l'adresse : le navigateur ne l'envoie jamais avec la page.
 * Sans elle, le numéro et le téléphone sont demandés.
 */
export function TrackOrder() {
  const { number = '' } = useParams();
  const key = useLocation().hash.slice(1);
  const query = useQuery({
    queryKey: queryKeys.market('order', number, key),
    queryFn: () => marketApi.order(number, key),
    enabled: key !== '',
    // La boutique peut répondre pendant que la page est ouverte
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
  const isUnknown = query.error ? toApiFailure(query.error).status === 404 : false;

  if (!key || isUnknown) return <FindOrder number={number} />;
  return (
    <QueryView query={query}>{(order) => <Tracking order={order} orderKey={key} />}</QueryView>
  );
}

function Tracking({ order, orderKey }: { order: TrackedOrder; orderKey: string }) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const status = useOrderStatus();
  const quantity = useOrderedQuantity();
  const { isAuthenticated } = useAuth();
  useMarketTitle(t('order.title', { code: order.number }));
  // En cours, l'échange est ce qu'on vient lire ; terminé, il suit la commande
  const claim = order.claim && <OrderClaim order={order} orderKey={orderKey} claim={order.claim} />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {isAuthenticated && order.is_saved && (
            <Link
              to="/market/account"
              className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded text-sm text-neutral-600 hover:underline dark:text-neutral-400"
            >
              <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              {t('account.orders')}
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
            {t('order.title', { code: order.number })}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-neutral-600 dark:text-neutral-400">
            <span className={ORDER_BADGES[order.status]}>
              {status(order.status, order.fulfilment)}
            </span>
            {t('track.placedOn', { date: formatDate(order.created_at, MOMENT) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {isAuthenticated && !order.is_saved && <Keep order={order} orderKey={orderKey} />}
          {order.can_cancel && <Cancel order={order} orderKey={orderKey} />}
        </div>
      </div>

      <Notice order={order} />

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-8">
          {order.claim?.status === 'open' && claim}
          <Block id="steps" title={t('order.history')}>
            <OrderSteps order={order} />
            {(order.carrier || order.tracking_number) && (
              <p className="mt-4 text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">{t('order.parcel')} </span>
                <strong className="select-all">
                  <bdi>{[order.carrier, order.tracking_number].filter(Boolean).join(' · ')}</bdi>
                </strong>
              </p>
            )}
          </Block>
          <Block id="items" title={t('order.items')}>
            <ul className="divide-y dark:divide-neutral-800">
              {order.items.map((item, index) => (
                <li key={index} className="flex items-center gap-4 py-3 first:pt-0">
                  <Thumbnail picture={item.image} />
                  <div className="min-w-0 flex-1">
                    {item.slug ? (
                      <Link
                        to={`/market/p/${item.slug}`}
                        dir="auto"
                        className="block break-words rounded font-medium hover:underline rtl:text-right"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <p dir="auto" className="break-words font-medium rtl:text-right">
                        {item.title}
                      </p>
                    )}
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {item.variant && `${item.variant} · `}
                      <bdi>
                        {quantity(item)} {amount(item.unit_price)}
                      </bdi>
                    </p>
                  </div>
                  <span className="whitespace-nowrap font-medium tabular-nums">
                    {amount(item.line_total)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-2 border-t pt-4 tabular-nums dark:border-neutral-800">
              <Sum label={t('order.deliveryFee')}>
                {isZero(order.delivery_fee) ? t('order.free') : amount(order.delivery_fee)}
              </Sum>
              <Sum label={t('order.total')}>
                <strong className="text-lg">{amount(order.total)}</strong>
              </Sum>
              {!isZero(order.paid_amount) && (
                <Sum label={t(order.status === 'refunded' ? 'track.kept' : 'track.paid')}>
                  {amount(order.paid_amount)}
                </Sum>
              )}
            </dl>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {t(`order.method.${order.payment_method}`)}
              {order.payment_status && (
                <span className={ORDER_PAYMENT_BADGES[order.payment_status]}>
                  {t(`order.payment.${order.payment_status}`)}
                </span>
              )}
            </p>
          </Block>
          {order.claim?.status !== 'open' && claim}
        </div>

        <aside className="space-y-8 rounded-xl border p-5 dark:border-neutral-800">
          <div className="space-y-4">
            <Shop order={order} />
            {order.can_claim && <OpenClaim order={order} orderKey={orderKey} />}
          </div>
          <Where order={order} />
        </aside>
      </div>
    </div>
  );
}

/** Ce que l'acheteur doit savoir de l'état de sa commande, et qu'un mot ne dit pas. */
function Notice({ order }: { order: TrackedOrder }) {
  const { t, formatDate } = useI18n();
  const { status, status_reason: reason, expires_at: expiry } = order;
  const last = order.events.at(-1);

  if (status === 'pending' && expiry)
    return <Alert tone="info">{t('track.expires', { date: formatDate(expiry, MOMENT) })}</Alert>;
  if ((status === 'refused' || status === 'cancelled') && reason)
    return <Alert tone="warning">{t('track.reason', { label: reason })}</Alert>;
  if (status === 'cancelled' && last?.actor === 'system')
    return <Alert tone="warning">{t('track.expired')}</Alert>;
  return null;
}

/** Commande passée sans compte, ou avant de se connecter : la clé du lien prouve qu'elle est à la personne. */
function Keep({ order, orderKey }: { order: TrackedOrder; orderKey: string }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [isSaving, setSaving] = useState(false);

  const keep = async () => {
    setSaving(true);
    try {
      const saved = await marketAccountApi.keepOrder(order.number, orderKey);
      queryClient.setQueryData(queryKeys.market('order', order.number, orderKey), saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.market('account') });
      toast.success(t('account.orderKept'));
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
      setSaving(false);
    }
  };

  return (
    <Button variant="outline" loading={isSaving} onClick={() => void keep()}>
      {t('account.keepOrder')}
    </Button>
  );
}

function Cancel({ order, orderKey }: { order: TrackedOrder; orderKey: string }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const queryKey = queryKeys.market('order', order.number, orderKey);

  const cancel = async () => {
    try {
      queryClient.setQueryData(queryKey, await marketApi.cancelOrder(order.number, orderKey));
      void queryClient.invalidateQueries({ queryKey: queryKeys.market('account') });
      toast.success(t('track.cancelled'));
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
      // Acceptée entre-temps : la page le montre
      await queryClient.invalidateQueries({ queryKey });
    }
  };

  return (
    <ConfirmButton
      trigger={<Button variant="outline">{t('track.cancel')}</Button>}
      question={t('track.cancelQuestion')}
      consequence={t('track.cancelHint')}
      confirmLabel={t('track.cancel')}
      cancelLabel={t('track.keep')}
      onConfirm={cancel}
    />
  );
}

function Shop({ order }: { order: TrackedOrder }) {
  const { t } = useI18n();
  const { store } = order;
  const whatsapp = store.whatsapp && internationalPhone(store.whatsapp);
  const isOpen = ['confirmed', 'preparing', 'ready', 'shipped'].includes(order.status);

  return (
    <Block id="shop" title={t('track.shop')}>
      {store.is_open ? (
        <Link
          to={`/market/shops/${store.slug}`}
          dir="auto"
          className="block rounded font-medium underline rtl:text-right"
        >
          {store.name}
        </Link>
      ) : (
        <p dir="auto" className="font-medium rtl:text-right">
          {store.name}
        </p>
      )}
      {isOpen && (
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t('track.callToCancel')}
        </p>
      )}
      <ul className="mt-3 flex flex-wrap gap-2">
        {store.phone && (
          <Contact href={`tel:${store.phone.replace(/[^\d+]/g, '')}`} icon={<Phone />}>
            <bdi dir="ltr">{store.phone}</bdi>
          </Contact>
        )}
        {whatsapp && (
          <Contact href={`https://wa.me/${whatsapp}`} icon={<MessageCircle />} external>
            WhatsApp
          </Contact>
        )}
        {store.email && (
          <Contact href={`mailto:${store.email}`} icon={<Mail />}>
            {store.email}
          </Contact>
        )}
      </ul>
    </Block>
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
    <li className="min-w-0">
      <Button asChild variant="outline" className="max-w-full break-all [&_svg]:h-4 [&_svg]:w-4">
        <a href={href} {...(external && { target: '_blank', rel: 'noreferrer' })}>
          {icon}
          {children}
        </a>
      </Button>
    </li>
  );
}

/** Où la commande est remise : chez l'acheteur, ou à la boutique. */
function Where({ order }: { order: TrackedOrder }) {
  const { t } = useI18n();
  const names = useMarketNames();
  const isPickup = order.fulfilment === 'pickup';
  const place = isPickup ? order.store : order;

  return (
    <Block id="where" title={t(isPickup ? 'track.pickupAt' : 'track.deliverTo')}>
      <div className="space-y-1 text-sm">
        {!isPickup && (
          <p className="font-medium">
            <bdi>{order.contact_name}</bdi> · <bdi dir="ltr">{order.contact_phone}</bdi>
          </p>
        )}
        <p dir="auto" className="break-words rtl:text-right">
          {[place.address, place.commune, names.wilaya(place.wilaya)].filter(Boolean).join(', ')}
        </p>
        {isPickup && order.store.pickup_note && (
          <p
            dir="auto"
            className="whitespace-pre-line text-neutral-600 dark:text-neutral-400 rtl:text-right"
          >
            {order.store.pickup_note}
          </p>
        )}
      </div>
    </Block>
  );
}

function Sum({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-neutral-600 dark:text-neutral-400">{label}</dt>
      <dd className="whitespace-nowrap">{children}</dd>
    </div>
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-4 text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
