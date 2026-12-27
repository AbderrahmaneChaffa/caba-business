import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { catalogApi, queryKeys, type ListParams } from '../../services/api';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';

interface ExchangeSummariesProps {
  params: ListParams;
  empty: ReactNode;
  footer?: ReactNode;
}

/** Pour chaque devise obtenue : quantité, dinars payés, taux moyen et surcoût du change. */
export function ExchangeSummaries({ params, empty, footer }: ExchangeSummariesProps) {
  const { t } = useI18n();
  const { amount, rate, gap } = useAmounts();
  const workspaceId = useWorkspaceId();
  const query = useQuery({
    queryKey: queryKeys.business(workspaceId, 'currencyExchanges', 'summary', params),
    queryFn: () => catalogApi.exchangeSummary(workspaceId, params),
  });

  return (
    <QueryView query={query}>
      {(lines) =>
        lines.length === 0 ? (
          <>{empty}</>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {lines.map((line) => (
                <li
                  key={line.currency_id}
                  className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3 first:pt-0"
                >
                  <span>
                    <strong className="font-semibold">
                      <bdi>{amount(line.received_amount, line.currency)}</bdi>
                    </strong>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      <bdi>{amount(line.amount_dzd)}</bdi> ·{' '}
                      {t('exchange.operations', { count: line.operations })}
                    </span>
                  </span>
                  <span className="sm:text-end">
                    <span className="font-medium">
                      {t('exchange.averageRate')} :{' '}
                      <bdi>
                        {rate(line.average_rate)} {t('common.dzd')}
                      </bdi>
                    </span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      {line.cost ? (
                        <>
                          {t('exchange.cost')} : <bdi>{gap(line.cost)}</bdi>
                        </>
                      ) : (
                        t('exchange.costUnknown')
                      )}
                    </span>
                    {line.cost && line.without_official > 0 && (
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                        {t('exchange.withoutOfficial', { count: line.without_official })}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {footer}
          </div>
        )
      }
    </QueryView>
  );
}
