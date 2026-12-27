import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useInvoicePage, useOpenPdf } from '../../shared/hooks/useInvoices';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Invoice } from '../../shared/types';

export function Invoices() {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    kind: get('kind'),
    status: get('status'),
    from: get('from'),
    to: get('to'),
  };
  const query = useInvoicePage({ ...filters, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.invoices');

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.invoices')} subtitle={t('invoice.subtitle')} />
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('invoice.search')} value={filters.search ?? ''} onSearch={onSearch} />
        <select
          aria-label={t('invoice.kind')}
          value={filters.kind ?? ''}
          onChange={(event) => set({ kind: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('invoice.allKinds')}</option>
          <option value="invoice">{t('invoice.invoices')}</option>
          <option value="credit_note">{t('invoice.creditNotes')}</option>
        </select>
        <select
          aria-label={t('common.status')}
          value={filters.status ?? ''}
          onChange={(event) => set({ status: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('common.allStatuses')}</option>
          <option value="issued">{t('invoice.status.issued')}</option>
          <option value="cancelled">{t('invoice.status.cancelled')}</option>
        </select>
        {(['from', 'to'] as const).map((name) => (
          <input
            key={name}
            type="date"
            aria-label={t(`common.${name}`)}
            value={filters[name] ?? ''}
            onChange={(event) => set({ [name]: event.target.value })}
            className="input h-11 w-auto py-0"
          />
        ))}
      </div>
      <QueryView query={query}>
        {({ data: invoices, meta, totals }) =>
          invoices.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('invoice.empty')}>{t('invoice.emptyHint')}</EmptyState>
            )
          ) : (
            <>
              <div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('invoice.total')}
                </p>
                <p className="text-xl font-semibold tabular-nums">
                  <bdi>{amount(totals.total_amount)}</bdi>
                </p>
              </div>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('invoice.number')}</th>
                      <th className="table-head hidden md:table-cell">{t('invoice.date')}</th>
                      <th className="table-head hidden lg:table-cell">{t('invoice.sale')}</th>
                      <th className="table-head text-end">{t('invoice.amount')}</th>
                      <th className="table-head">
                        <span className="sr-only">{t('common.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((invoice) => (
                      <InvoiceRow key={invoice.id} invoice={invoice} />
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}

function InvoiceRow({ invoice }: { invoice: Invoice }) {
  const { t } = useI18n();
  const { amount, day } = useAmounts();
  const { opening, openInvoice } = useOpenPdf();
  const { sale, kind } = invoice;
  const isCancelled = invoice.status === 'cancelled';

  return (
    <tr className="table-row last:border-0">
      <td className="table-data">
        <Link to={`/sales/${sale.id}`} className="font-medium hover:underline">
          <bdi>{invoice.number}</bdi>
        </Link>
        <span className="mt-0.5 block break-words text-neutral-600 dark:text-neutral-400">
          {invoice.customer ?? t('customer.walkIn')}
        </span>
        <span className="text-neutral-600 dark:text-neutral-400 md:hidden">
          {day(invoice.invoice_date)}
        </span>
        <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
          {isCancelled && (
            <span className="badge-destructive" title={invoice.cancel_reason ?? undefined}>
              {t(kind === 'invoice' ? 'invoice.status.cancelled' : 'invoice.creditNoteCancelled')}
            </span>
          )}
          {kind === 'credit_note' && (
            <span className="badge-secondary">
              {t('invoice.corrects', { number: invoice.original?.number ?? '—' })}
            </span>
          )}
          {!isCancelled && kind === 'invoice' && sale.payment_status && (
            <span className={sale.payment_status === 'paid' ? 'badge-success' : 'badge-warning'}>
              {t(`sale.payment.${sale.payment_status}`)}
            </span>
          )}
        </span>
      </td>
      <td className="table-data hidden md:table-cell">{day(invoice.invoice_date)}</td>
      <td className="table-data hidden lg:table-cell">
        <bdi>{sale.code}</bdi>
      </td>
      <td
        className={`table-data whitespace-nowrap text-end font-medium tabular-nums ${isCancelled ? 'line-through opacity-60' : ''}`}
      >
        <bdi>
          {kind === 'credit_note' && '− '}
          {amount(invoice.total_amount)}
        </bdi>
      </td>
      <td className="table-data w-0 text-end">
        <Button
          size="sm"
          variant="outline"
          loading={opening === invoice.id}
          onClick={() => void openInvoice(invoice.id)}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">PDF</span>
          <span className="sr-only"> {invoice.number}</span>
        </Button>
      </td>
    </tr>
  );
}
