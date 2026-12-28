import { useQuery } from '@tanstack/react-query';
import { adminApi, queryKeys } from '../../services/api';
import { MonthChart } from '../../shared/components/charts/MonthChart';
import { DetailSection } from '../../shared/components/Details';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { isZero } from '../../shared/utils/decimal';

/** Ce que les abonnements ont vraiment rapporté, mois par mois et par offre. */
export function Revenue() {
  const { t, formatNumber, formatDate } = useI18n();
  const { amount } = useAmounts();
  const { data } = useQuery({
    queryKey: queryKeys.admin('payments', 'revenue'),
    queryFn: adminApi.revenue,
    staleTime: 0,
  });
  // Rien à dessiner tant qu'aucun paiement n'a été accepté
  if (!data || data.months.every(({ total }) => isZero(total))) return null;

  const rows = [
    ...data.months
      .filter(({ payments }) => payments > 0)
      .map(({ month, ...row }) => ({
        name: formatDate(`${month}-01`, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
        ...row,
      })),
    ...data.by_plan,
  ];

  return (
    <DetailSection id="revenue" title={t('admin.revenue')}>
      <MonthChart
        label={t('admin.revenue')}
        series={[t('admin.received')]}
        months={data.months.map(({ month, total }) => ({ month, values: [total] }))}
      />
      <details className="text-sm">
        <summary className="cursor-pointer rounded py-1 underline underline-offset-2">
          {t('admin.showTable')}
        </summary>
        <table className="mt-2 w-full">
          <thead className="sr-only">
            <tr>
              <th>{t('admin.period')}</th>
              <th>{t('admin.payments')}</th>
              <th>{t('admin.received')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, total, payments }) => (
              <tr key={name} className="border-t border-neutral-200 dark:border-neutral-800">
                <th scope="row" className="py-2 text-start font-medium">
                  {name}
                </th>
                <td className="py-2 text-end tabular-nums">{formatNumber(payments)}</td>
                <td className="py-2 text-end tabular-nums">
                  <bdi>{amount(total)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </DetailSection>
  );
}
