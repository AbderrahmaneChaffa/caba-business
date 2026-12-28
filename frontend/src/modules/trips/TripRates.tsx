import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection } from '../../shared/components/Details';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMutations, usePage } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Trip } from '../../shared/types';
import { ExchangeForm } from '../currency-exchange/ExchangeForm';
import { ExchangeSummaries } from '../currency-exchange/ExchangeSummaries';
import { RateForm } from '../exchange-rates/RateForm';

/** Argent changé pour un voyage et taux qui lui sont propres. */
export function TripRates({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { rate, day } = useAmounts();
  const [adding, setAdding] = useState<'exchange' | 'rate' | null>(null);
  const canManage = can('manage_exchange_rates');
  const canExchange = useWorkspace().currentWorkspace?.features.includes('multi_currency') ?? true;
  const { remove } = useMutations('exchangeRates');
  const rates = usePage('exchangeRates', { trip_id: trip.id, per_page: 100 });
  const fixed = rates.data?.items.filter(({ from_operation }) => !from_operation) ?? [];
  // La devise du voyage n'est proposée que si elle est étrangère
  const currencyId = trip.currency?.is_base ? '' : trip.currency_id;

  return (
    <DetailSection
      id="trip-rates"
      title={t('trip.rates')}
      actions={
        canManage &&
        trip.status !== 'cancelled' && (
          <span className="flex flex-wrap gap-2">
            {canExchange && (
              <Button size="sm" variant="outline" onClick={() => setAdding('exchange')}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('exchange.new')}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setAdding('rate')}>
              {t('trip.fixRate')}
            </Button>
          </span>
        )
      }
    >
      <ExchangeSummaries
        params={{ trip_id: trip.id }}
        empty={
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('trip.noExchange')}</p>
        }
        footer={
          <Link to={`/currency-exchange?trip_id=${trip.id}`} className="text-sm underline">
            {t('exchange.history')}
          </Link>
        }
      />
      {fixed.length > 0 && (
        <div>
          <h3 className="text-sm font-medium">{t('trip.fixedRates')}</h3>
          <ul className="mt-1 divide-y divide-neutral-200 dark:divide-neutral-800">
            {fixed.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <bdi className="font-medium">
                    1 {item.currency?.code} = {rate(item.rate)} {t('common.dzd')}
                  </bdi>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                    {t(`rate.type.${item.rate_type}`)} · {day(item.rate_date)}
                  </span>
                </span>
                {canManage && (
                  <DeleteButton
                    compact
                    name={`${item.currency?.code}, ${day(item.rate_date)}`}
                    consequence={t('rate.deleteHint')}
                    onDelete={() => remove(item.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding === 'exchange' && (
        <ExchangeForm tripId={trip.id} currencyId={currencyId} onClose={() => setAdding(null)} />
      )}
      {adding === 'rate' && (
        <RateForm tripId={trip.id} currencyId={currencyId} onClose={() => setAdding(null)} />
      )}
    </DetailSection>
  );
}
