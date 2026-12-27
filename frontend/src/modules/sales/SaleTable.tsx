import { Link } from 'react-router-dom';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale } from '../../shared/types';
import { isNegative, isZero, subtract } from '../../shared/utils/decimal';
import { SaleBadges } from './SaleBadges';

const muted = 'text-neutral-500 dark:text-neutral-400';

/** Lignes de ventes. Sans « showCustomer », dans la fiche d'un client, le code sert de titre. */
export function SaleTable({ sales, showCustomer }: { sales: Sale[]; showCustomer: boolean }) {
  const { t } = useI18n();
  const { amount, day } = useAmounts();

  return (
    <table className="table">
      <thead className="table-header">
        <tr>
          <th className="table-head">{t('sale.sale')}</th>
          <th className="table-head hidden md:table-cell">{t('common.status')}</th>
          <th className="table-head text-end">{t('purchase.total')}</th>
        </tr>
      </thead>
      <tbody>
        {sales.map((sale) => {
          const rest = sale.payment_status === null ? '0' : sale.balance_due;
          return (
            <tr key={sale.id} className="table-row last:border-0">
              <td className="table-data">
                <Link to={`/sales/${sale.id}`} className="break-words font-medium hover:underline">
                  {showCustomer ? (sale.customer?.name ?? t('customer.walkIn')) : sale.code}
                </Link>
                <span className={`mt-0.5 block ${muted}`}>
                  {showCustomer && (
                    <>
                      <bdi>{sale.code}</bdi> ·{' '}
                    </>
                  )}
                  {day(sale.sale_date)}
                </span>
                <span className="mt-1.5 block md:hidden">
                  <SaleBadges sale={sale} />
                </span>
              </td>
              <td className="table-data hidden md:table-cell">
                <SaleBadges sale={sale} />
              </td>
              <td className="table-data text-end tabular-nums">
                <bdi className="whitespace-nowrap font-medium">
                  {amount(subtract(sale.total_amount, sale.returned_amount))}
                </bdi>
                {!isZero(rest.replace('-', '')) && sale.payment_status !== 'unpaid' && (
                  <span className={`block ${muted}`}>
                    {t(isNegative(rest) ? 'sale.toRefund' : 'sale.toCollect')}{' '}
                    <bdi className="whitespace-nowrap">{amount(rest.replace('-', ''))}</bdi>
                  </span>
                )}
                {sale.is_overdue && sale.due_date && (
                  <span className={`block ${muted}`}>
                    {t('sale.dueDate')}{' '}
                    <bdi className="whitespace-nowrap">{day(sale.due_date)}</bdi>
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
