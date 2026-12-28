import { useState } from 'react';
import { subscriptionApi } from '../../services/api';
import { DetailSection } from '../../shared/components/Details';
import { FileLink } from '../../shared/components/FileLink';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useSubscriptionPayments } from '../../shared/hooks/useSubscription';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SubscriptionPayment } from '../../shared/types';
import { PAYMENT_BADGES } from '../../shared/utils/paymentBadges';

/** Paiements de l'espace, du plus récent au plus ancien, avec leur période et leur justificatif. */
export function PaymentHistory() {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const query = useSubscriptionPayments(page);

  return (
    <DetailSection id="payments" title={t('subscription.payments')}>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('subscription.noPayment')}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {data.map((payment) => (
                  <PaymentRow key={payment.id} payment={payment} />
                ))}
              </ul>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}

function PaymentRow({ payment }: { payment: SubscriptionPayment }) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const workspaceId = useWorkspaceId();
  const day = (instant: string) => formatDate(instant, { dateStyle: 'medium' });

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-medium">
          {payment.plan.name} · {t(`admin.cycle.${payment.billing_cycle}`)}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          <bdi>{payment.number}</bdi> · {day(payment.created_at)}
        </p>
        {payment.period_starts_at && payment.period_ends_at && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('subscription.period', {
              date: day(payment.period_starts_at),
              label: day(payment.period_ends_at),
            })}
          </p>
        )}
        {payment.file_name && (
          <div className="mt-1 text-sm">
            <FileLink
              name={payment.file_name}
              load={() => subscriptionApi.proof(workspaceId, payment.id)}
            />
          </div>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <bdi className="font-medium tabular-nums">{amount(payment.amount, payment.currency)}</bdi>
        <span className={PAYMENT_BADGES[payment.status]}>
          {t(`subscription.paymentStatus.${payment.status}`)}
        </span>
      </div>
    </li>
  );
}
