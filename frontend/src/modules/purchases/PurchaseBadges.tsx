import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PaymentStatus, Purchase, PurchaseStatus } from '../../shared/types';

const STATUS: Record<PurchaseStatus, string> = {
  draft: 'badge-secondary',
  ordered: 'badge-warning',
  partial: 'badge-warning',
  received: 'badge-success',
  cancelled: 'badge-destructive',
};
const PAYMENT: Record<PaymentStatus, string> = {
  unpaid: 'badge-secondary',
  partial: 'badge-warning',
  paid: 'badge-success',
};

/** Avancement d'un achat et, s'il engage l'entreprise, de son paiement. */
export function PurchaseBadges({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const engaged = purchase.status !== 'draft' && purchase.status !== 'cancelled';
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <span className={STATUS[purchase.status]}>{t(`purchase.status.${purchase.status}`)}</span>
      {engaged && (
        <span className={PAYMENT[purchase.payment_status]}>
          {t(`purchase.payment.${purchase.payment_status}`)}
        </span>
      )}
    </span>
  );
}
