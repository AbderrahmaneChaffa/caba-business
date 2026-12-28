import { useAmounts } from '../../shared/hooks/useAmounts';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Notice } from '../../shared/types';

/** Les premiers noms, puis des points de suspension s'il y en a d'autres. */
const some = (names: string[], count: number) =>
  names.join(', ') + (count > names.length ? '…' : '');

/** Phrase d'une notification, et page où agir. */
export function useNoticeText() {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const roles = useRoleNames();

  return (notice: Notice): { text: string; to: string } => {
    switch (notice.type) {
      case 'expense_submitted': {
        const { by, code, amount: value, currency, expense_id } = notice.data;
        const facts = { name: by, code, amount: amount(value, currency) };
        return { text: t('notice.expense_submitted', facts), to: `/expenses/${expense_id}` };
      }
      case 'expense_decided': {
        const { by, code, amount: value, currency, expense_id, decision, reason } = notice.data;
        const text = t(`notice.expense_decided.${decision}`, {
          name: by,
          code,
          amount: amount(value, currency),
          label: reason ?? '',
        });
        return { text, to: `/expenses/${expense_id}` };
      }
      case 'late_customers': {
        const { count, total, names } = notice.data;
        // Un même client peut avoir plusieurs ventes en retard : moins de trois noms, la liste est complète
        const label = some(names, names.length < 3 ? names.length : count);
        return {
          text: t('notice.late_customers', { count, amount: amount(total), label }),
          to: '/customers?tab=receivables',
        };
      }
      case 'late_purchases': {
        const { count, names } = notice.data;
        return {
          text: t('notice.late_purchases', { count, label: some(names, count) }),
          to: '/purchases?status=late',
        };
      }
      case 'low_stock': {
        const { count, names } = notice.data;
        return {
          text: t('notice.low_stock', { count, label: some(names, count) }),
          to: '/inventory?state=low',
        };
      }
      case 'member_joined':
        return {
          text: t('notice.member_joined', {
            name: notice.data.name,
            label: roles.name(notice.data.role),
          }),
          to: '/team',
        };
      case 'support_requested':
        return {
          text: t('notice.support_requested', { label: notice.data.reason }),
          to: '/settings',
        };
      case 'subscription': {
        const { kind, plan = '', date, reason = '' } = notice.data;
        return {
          text: t(`notice.subscription.${kind}`, {
            plan,
            date: date ? formatDate(date, { dateStyle: 'long' }) : '',
            label: reason,
          }),
          to: '/subscriptions',
        };
      }
      case 'store_status': {
        const { store, action, reason } = notice.data;
        return {
          text: t(`notice.store_status.${action}`, { name: store, label: reason ?? '' }),
          to: '/store',
        };
      }
      case 'listing_status': {
        const { listing_id, title, action, reason } = notice.data;
        return {
          text: t(`notice.listing_status.${action}`, { name: title, label: reason ?? '' }),
          to: `/store/listings/${listing_id}`,
        };
      }
      case 'market_order_received': {
        const { order_id, number, total } = notice.data;
        return {
          text: t('notice.market_order_received', { code: number, amount: amount(total) }),
          to: `/store/orders/${order_id}`,
        };
      }
      case 'market_order_cancelled': {
        const { order_id, number, action } = notice.data;
        return {
          text: t(`notice.market_order_cancelled.${action}`, { code: number }),
          to: `/store/orders/${order_id}`,
        };
      }
      case 'market_claim': {
        const { order_id, number, action } = notice.data;
        return {
          text: t(`notice.market_claim.${action}`, { code: number }),
          to: `/store/orders/${order_id}`,
        };
      }
    }
  };
}
