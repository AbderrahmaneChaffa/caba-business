import { Link } from 'react-router-dom';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useReceivables } from '../../shared/hooks/useInvoices';
import { useListParams } from '../../shared/hooks/useListParams';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { RECEIVABLE_AGES, type ReceivableAmounts } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { ReminderMenu } from './ReminderMenu';

/** Qui doit combien, et depuis combien de temps. Le plus gros montant d'abord. */
export function Receivables() {
  const { t } = useI18n();
  const { amount, day } = useAmounts();
  const { page, set } = useListParams();
  const query = useReceivables(page);
  const cell = (amounts: ReceivableAmounts, age: (typeof RECEIVABLE_AGES)[number]) =>
    isZero(amounts[age]) ? '—' : amount(amounts[age]);

  return (
    <QueryView query={query}>
      {({ data: rows, meta, totals }) =>
        rows.length === 0 ? (
          <EmptyState title={t('receivable.empty')}>{t('receivable.emptyHint')}</EmptyState>
        ) : (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
              {(['total', ...RECEIVABLE_AGES] as const).map((age) => (
                <div key={age}>
                  <dt className="text-sm text-neutral-600 dark:text-neutral-400">
                    {t(`receivable.${age}`)}
                  </dt>
                  <dd
                    className={`text-lg font-semibold tabular-nums ${
                      age === 'older' && !isZero(totals.older)
                        ? 'text-loss-700 dark:text-loss-400'
                        : ''
                    }`}
                  >
                    <bdi>{amount(totals[age])}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="card overflow-hidden">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-head">{t('customer.customer')}</th>
                    {RECEIVABLE_AGES.map((age) => (
                      <th key={age} className="table-head hidden text-end lg:table-cell">
                        {t(`receivable.${age}`)}
                      </th>
                    ))}
                    <th className="table-head text-end">{t('receivable.total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.customer.id} className="table-row last:border-0">
                      <td className="table-data">
                        <Link
                          to={`/customers/${row.customer.id}`}
                          className="break-words font-medium hover:underline"
                        >
                          {row.customer.name}
                        </Link>
                        <span className="mt-0.5 block text-neutral-600 dark:text-neutral-400">
                          {t('receivable.oldest', { date: day(row.oldest_on) })}
                        </span>
                        {row.customer.phone && (
                          <a
                            href={`tel:${row.customer.phone.replace(/[^\d+]/g, '')}`}
                            className="text-neutral-600 underline dark:text-neutral-400"
                          >
                            <bdi>{row.customer.phone}</bdi>
                          </a>
                        )}
                        {/* Les colonnes d'ancienneté ne tiennent pas sur un petit écran */}
                        <span className="mt-1 block space-y-0.5 text-neutral-600 dark:text-neutral-400 lg:hidden">
                          {RECEIVABLE_AGES.filter((age) => !isZero(row[age])).map((age) => (
                            <span key={age} className="block">
                              {t(`receivable.${age}`)} : <bdi>{amount(row[age])}</bdi>
                            </span>
                          ))}
                        </span>
                      </td>
                      {RECEIVABLE_AGES.map((age) => (
                        <td
                          key={age}
                          className="table-data hidden whitespace-nowrap text-end tabular-nums lg:table-cell"
                        >
                          <bdi>{cell(row, age)}</bdi>
                        </td>
                      ))}
                      <td className="table-data whitespace-nowrap text-end font-semibold tabular-nums">
                        <bdi className="block">{amount(row.total)}</bdi>
                        <span className="mt-1.5 inline-block font-normal">
                          <ReminderMenu customer={row.customer} balance={row.total} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('receivable.hint')}</p>
          </div>
        )
      }
    </QueryView>
  );
}
