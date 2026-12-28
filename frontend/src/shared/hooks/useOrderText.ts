import { useI18n } from '../i18n/I18nProvider';
import type { Fulfilment, MarketOrder, OrderPaymentStatus, OrderStatus } from '../types';
import { useReferenceNames } from './useReferenceNames';

export const ORDER_BADGES = {
  pending: 'badge-warning',
  confirmed: 'badge-primary',
  preparing: 'badge-primary',
  ready: 'badge-primary',
  shipped: 'badge-primary',
  delivered: 'badge-success',
  refunded: 'badge-secondary',
  refused: 'badge-destructive',
  cancelled: 'badge-secondary',
} satisfies Record<OrderStatus, string>;

export const ORDER_PAYMENT_BADGES = {
  pending: 'badge-warning',
  partial: 'badge-warning',
  paid: 'badge-success',
  refund_due: 'badge-warning',
  refunded: 'badge-secondary',
} satisfies Record<OrderPaymentStatus, string>;

/** Un retrait est « prêt à être retiré » puis « retiré », une livraison « prête à partir » puis « livrée ». */
export function useOrderStatus() {
  const { t } = useI18n();
  return (status: OrderStatus, fulfilment: Fulfilment) =>
    fulfilment === 'pickup' && (status === 'ready' || status === 'delivered')
      ? t(`order.status.${status}.pickup`)
      : t(`order.status.${status}`);
}

/** « 2 × », ou « 2 Carton × » quand on n'achète pas à la pièce. */
export function useOrderedQuantity() {
  const { unit } = useReferenceNames();
  return ({
    quantity,
    unit_names: { unit: sold },
  }: Pick<NonNullable<MarketOrder['items']>[number], 'quantity' | 'unit_names'>) =>
    sold.symbol === 'pcs' && sold.is_shared ? `${quantity} ×` : `${quantity} ${unit(sold)} ×`;
}
