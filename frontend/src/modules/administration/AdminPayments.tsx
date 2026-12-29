import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { SUBSCRIPTION_PAYMENT_STATUSES, type AdminPayment } from '../../shared/types';
import { PAYMENT_BADGES } from '../../shared/utils/paymentBadges';
import { useAdminPage } from './adminQueries';
import { FilterSelect } from '../../shared/components/Filters';
import { PaymentReview } from './PaymentReview';
import { Revenue } from './Revenue';

/** Virements des commerçants. Ceux à vérifier se filtrent en tête, du plus ancien au plus récent. */
export function AdminPayments() {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), status: get('status') };
  const query = useAdminPage('payments', { ...filters, page });
  const [reviewing, setReviewing] = useState<AdminPayment | null>(null);
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('admin.payments');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.payments')} subtitle={t('admin.paymentsText')} />
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('admin.searchPayments')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={SUBSCRIPTION_PAYMENT_STATUSES.map((value) => ({
            value,
            label: t(`subscription.paymentStatus.${value}`),
          }))}
          onChange={(status) => set({ status })}
        />
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            filters.search || (filters.status && filters.status !== 'in_review') ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('admin.noPayment')}>{t('admin.noPaymentHint')}</EmptyState>
            )
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('admin.workspace')}</th>
                      <th className="table-head hidden md:table-cell">{t('admin.plan')}</th>
                      <th className="table-head hidden lg:table-cell">{t('admin.sentAt')}</th>
                      <th className="table-head hidden text-end sm:table-cell">
                        {t('admin.amount')}
                      </th>
                      <th className="table-head">
                        <span className="sr-only">{t('common.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((payment) => {
                      const status = (
                        <span className={PAYMENT_BADGES[payment.status]}>
                          {t(`subscription.paymentStatus.${payment.status}`)}
                        </span>
                      );
                      const isOpen = ['in_review', 'awaiting_proof'].includes(payment.status);
                      return (
                        <tr key={payment.id} className="table-row last:border-0">
                          <td className="table-data">
                            <Link
                              to={`/admin/workspaces/${payment.workspace.id}`}
                              className="break-words font-medium hover:underline"
                            >
                              {payment.workspace.name}
                            </Link>
                            <bdi className="block text-neutral-500 dark:text-neutral-400">
                              {payment.number}
                            </bdi>
                            <span className="mt-1.5 flex flex-wrap items-center gap-2 md:hidden">
                              {payment.plan.name} {status}
                            </span>
                            <bdi className="mt-1 block tabular-nums sm:hidden">
                              {amount(payment.amount, payment.currency)}
                            </bdi>
                          </td>
                          <td className="table-data hidden md:table-cell">
                            <span className="me-2">{payment.plan.name}</span>
                            {status}
                          </td>
                          <td className="table-data hidden lg:table-cell">
                            {formatDate(payment.created_at, { dateStyle: 'medium' })}
                          </td>
                          <td className="table-data hidden text-end tabular-nums sm:table-cell">
                            <bdi className="whitespace-nowrap">
                              {amount(payment.amount, payment.currency)}
                            </bdi>
                            <span className="block text-neutral-500 dark:text-neutral-400">
                              {t(`admin.cycle.${payment.billing_cycle}`)}
                            </span>
                          </td>
                          <td className="table-data text-end">
                            <Button variant="outline" onClick={() => setReviewing(payment)}>
                              {t(isOpen ? 'admin.review' : 'admin.details')}{' '}
                              <span className="sr-only">{payment.number}</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
      <Revenue />
      {reviewing && <PaymentReview payment={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}
