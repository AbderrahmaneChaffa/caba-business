import { useState } from 'react';
import toast from 'react-hot-toast';
import { Ban, Plus } from 'lucide-react';
import { salesApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMutations } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale, SalePayment } from '../../shared/types';
import { isNegative, isZero } from '../../shared/utils/decimal';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Argent reçu et rendu pour une vente, et ce qu'il reste à encaisser. */
export function SalePayments({ sale, onPay }: { sale: Sale; onPay: () => void }) {
  const { t } = useI18n();
  const canPay = usePermissions()('manage_sale_payments');
  const { amount } = useAmounts();
  const { act } = useMutations('sales');
  const [cancelling, setCancelling] = useState<SalePayment | null>(null);
  const payments = sale.payments ?? [];
  const isConfirmed = sale.status === 'confirmed';
  const isRefundDue = isNegative(sale.balance_due);
  const isRefund = cancelling?.type === 'refund';

  return (
    <DetailSection
      id="sale-payments"
      title={t('purchase.payments')}
      actions={
        canPay &&
        isConfirmed &&
        !isZero(sale.balance_due) && (
          <Button size="sm" variant="outline" onClick={onPay}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t(isRefundDue ? 'sale.refund' : 'sale.pay')}
          </Button>
        )
      }
    >
      {payments.length === 0 ? (
        <p className={muted}>
          {t(sale.status === 'draft' ? 'sale.payAfterConfirm' : 'purchase.noPayment')}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {payments.map((payment) => (
            <Payment
              key={payment.id}
              payment={payment}
              onCancel={canPay ? () => setCancelling(payment) : undefined}
            />
          ))}
        </ul>
      )}
      {isConfirmed && (
        <dl className="grid gap-4 border-t border-neutral-200 pt-4 tabular-nums dark:border-neutral-800 sm:grid-cols-3">
          {[
            { label: t('sale.collected'), value: sale.paid_amount },
            {
              label: t(isRefundDue ? 'sale.toRefund' : 'sale.toCollect'),
              value: sale.balance_due.replace('-', ''),
            },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className={muted}>{label}</dt>
              <dd className="font-semibold">
                <bdi>{amount(value)}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {cancelling && (
        <ReasonModal
          title={t(isRefund ? 'sale.cancelRefund' : 'purchase.cancelPayment')}
          hint={t(isRefund ? 'sale.cancelRefundHint' : 'sale.cancelPaymentHint')}
          confirmLabel={t(isRefund ? 'sale.cancelRefund' : 'purchase.cancelPayment')}
          onConfirm={async (reason) => {
            const done = await act((workspaceId) =>
              salesApi.cancelPayment(workspaceId, sale.id, cancelling.id, reason)
            );
            if (done)
              toast.success(t(isRefund ? 'sale.refundCancelled' : 'purchase.paymentCancelled'));
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </DetailSection>
  );
}

function Payment({
  payment,
  onCancel,
}: {
  payment: SalePayment;
  onCancel: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount, day } = useAmounts();
  const cancelled = payment.cancelled_at !== null;
  const isRefund = payment.type === 'refund';

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="break-words">
          <Dotted
            parts={[
              isRefund && t('sale.refundItem'),
              day(payment.payment_date),
              names.paymentMethod(payment.method),
            ]}
          />
        </p>
        {(payment.reference || payment.notes || payment.created_by) && (
          <p className={`break-words ${muted}`}>
            <Dotted parts={[payment.reference, payment.notes, payment.created_by]} />
          </p>
        )}
        {cancelled && (
          <p className={`mt-1 ${muted}`}>
            <span className="badge-destructive">{t('exchange.cancelled')}</span>{' '}
            {t('purchase.paymentCancelledBy', {
              name: payment.cancelled_by ?? '—',
              label: payment.cancel_reason ?? '—',
            })}
          </p>
        )}
      </div>
      <div className="flex items-start gap-1">
        <p
          className={`whitespace-nowrap text-end font-medium tabular-nums ${cancelled ? 'line-through opacity-60' : ''}`}
        >
          <bdi>
            {isRefund && '− '}
            {amount(payment.amount)}
          </bdi>
        </p>
        {onCancel && !cancelled && (
          <Button
            variant="ghost"
            size="icon"
            className="-mt-2"
            aria-label={t(isRefund ? 'sale.cancelRefund' : 'purchase.cancelPayment')}
            onClick={onCancel}
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}
