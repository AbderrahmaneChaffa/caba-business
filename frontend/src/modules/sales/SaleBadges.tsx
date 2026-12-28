import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale, SalePaymentStatus, SaleStatus } from '../../shared/types';

const STATUS: Record<SaleStatus, string> = {
  draft: 'badge-secondary',
  confirmed: 'badge-success',
  cancelled: 'badge-destructive',
};
const PAYMENT: Record<SalePaymentStatus, string> = {
  unpaid: 'badge-warning',
  partial: 'badge-warning',
  paid: 'badge-success',
  refund_due: 'badge-warning',
};

/** Une vente confirmée se résume à son paiement ; les autres, à leur statut. */
export function SaleBadges({ sale }: { sale: Sale }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {sale.payment_status ? (
        <span className={PAYMENT[sale.payment_status]}>
          {t(`sale.payment.${sale.payment_status}`)}
        </span>
      ) : (
        <span className={STATUS[sale.status]}>{t(`sale.status.${sale.status}`)}</span>
      )}
      {sale.source === 'market' && <span className="badge-outline">{t('sale.source.market')}</span>}
      {sale.is_overdue && <span className="badge-destructive">{t('sale.payment.overdue')}</span>}
    </span>
  );
}
