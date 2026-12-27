import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Ban, Plus } from 'lucide-react';
import { z } from 'zod';
import { catalogApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations, usePage, useTripOptions } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CurrencyExchange as Exchange } from '../../shared/types';
import { requiredText } from '../../shared/utils/forms';
import { ExchangeForm } from './ExchangeForm';
import { ExchangeSummaries } from './ExchangeSummaries';

export function CurrencyExchange() {
  const { t } = useI18n();
  const can = usePermissions();
  const canManage = can('manage_exchange_rates');
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<Exchange | null>(null);
  const { get, set, page } = useListParams();
  const filters = {
    trip_id: get('trip_id'),
    currency_id: get('currency_id'),
    from: get('from'),
    to: get('to'),
  };
  const filtered = Object.values(filters).some(Boolean);
  const query = usePage('currencyExchanges', { ...filters, page });
  const currencies = useAll('currencies');
  const trips = useTripOptions();
  usePageTitle('module.currencyExchange');

  const add = canManage && (
    <Button onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('exchange.new')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('module.currencyExchange')}
        subtitle={t('exchange.subtitle')}
        actions={add}
      />
      <div className="flex flex-wrap gap-3">
        <select
          aria-label={t('trip.trip')}
          value={filters.trip_id ?? ''}
          onChange={(event) => set({ trip_id: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('exchange.allTrips')}</option>
          {trips.data?.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label={t('common.currency')}
          value={filters.currency_id ?? ''}
          onChange={(event) => set({ currency_id: event.target.value })}
          className="input h-11 w-auto py-0"
        >
          <option value="">{t('rate.allCurrencies')}</option>
          {currencies.data
            ?.filter(({ is_base }) => !is_base)
            .map(({ id, code }) => (
              <option key={id} value={id}>
                {code}
              </option>
            ))}
        </select>
        {(['from', 'to'] as const).map((bound) => (
          <label key={bound} className="flex items-center gap-2 text-sm">
            {t(`common.${bound}`)}
            <input
              type="date"
              value={filters[bound] ?? ''}
              onChange={(event) => set({ [bound]: event.target.value })}
              className="input h-11 w-auto"
            />
          </label>
        ))}
      </div>

      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            filtered ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('exchange.empty')} action={add}>
                {t('exchange.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <section aria-labelledby="exchange-summary" className="card p-5 sm:p-6">
                <h2 id="exchange-summary" className="mb-4 font-semibold">
                  {t('exchange.summary')}
                </h2>
                <ExchangeSummaries params={filters} empty="—" />
              </section>
              <section aria-labelledby="exchange-history" className="space-y-4">
                <h2 id="exchange-history" className="font-semibold">
                  {t('exchange.history')}
                </h2>
                <div className="card overflow-hidden">
                  <table className="table">
                    <thead className="table-header">
                      <tr>
                        <th className="table-head">{t('common.date')}</th>
                        <th className="table-head text-end">{t('exchange.paid')}</th>
                        <th className="table-head text-end">{t('exchange.received')}</th>
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('exchange.effectiveRate')}
                        </th>
                        <th className="table-head hidden text-end lg:table-cell">
                          {t('exchange.cost')}
                        </th>
                        {canManage && (
                          <th className="table-head">
                            <span className="sr-only">{t('common.actions')}</span>
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((exchange) => (
                        <Row
                          key={exchange.id}
                          exchange={exchange}
                          onCancel={canManage ? () => setCancelling(exchange) : undefined}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={meta} onPage={(next) => set({ page: next })} />
              </section>
            </>
          )
        }
      </QueryView>
      {adding && <ExchangeForm tripId={filters.trip_id ?? ''} onClose={() => setAdding(false)} />}
      {cancelling && <CancelForm exchange={cancelling} onClose={() => setCancelling(null)} />}
    </div>
  );
}

function Row({ exchange, onCancel }: { exchange: Exchange; onCancel: (() => void) | undefined }) {
  const { t } = useI18n();
  const { amount, rate, gap, day } = useAmounts();
  const cancelled = exchange.cancelled_at !== null;
  const muted = 'block text-sm text-neutral-500 dark:text-neutral-400';
  const figure = `table-data text-end tabular-nums ${cancelled ? 'line-through opacity-60' : ''}`;

  return (
    <tr className="table-row last:border-0">
      <td className="table-data">
        {day(exchange.exchange_date)}
        <span className={muted}>
          <bdi>{exchange.code}</bdi>
          {exchange.provider && ` · ${exchange.provider}`}
        </span>
        {exchange.trip && (
          <Link to={`/trips/${exchange.trip.id}`} className="block text-sm underline">
            {exchange.trip.name}
          </Link>
        )}
        {cancelled && (
          <span className="mt-1 block text-sm">
            <span className="badge-destructive">{t('exchange.cancelled')}</span>{' '}
            {t('exchange.cancelledBy', {
              name: exchange.cancelled_by ?? '—',
              label: exchange.cancel_reason ?? '—',
            })}
          </span>
        )}
      </td>
      <td className={figure}>
        <bdi>{amount(exchange.paid_amount, exchange.paid_currency.code)}</bdi>
        {!exchange.paid_currency.is_base && (
          <bdi className={muted}>{amount(exchange.amount_dzd)}</bdi>
        )}
      </td>
      <td className={figure}>
        <bdi>{amount(exchange.received_amount, exchange.received_currency.code)}</bdi>
        <bdi className={`${muted} sm:hidden`}>
          {rate(exchange.effective_rate)} {t('common.dzd')}
        </bdi>
      </td>
      <td className={`${figure} hidden sm:table-cell`}>
        <bdi>
          {rate(exchange.effective_rate)} {t('common.dzd')}
        </bdi>
      </td>
      <td className={`${figure} hidden lg:table-cell`}>
        {exchange.cost ? (
          <>
            <bdi>{gap(exchange.cost)}</bdi>
            <span className={muted}>
              {t('rate.type.official')} : <bdi>{rate(exchange.official_rate ?? '0')}</bdi>
            </span>
          </>
        ) : (
          <span className="text-neutral-500">{t('exchange.costUnknown')}</span>
        )}
      </td>
      {onCancel && (
        <td className="table-data w-0 text-end">
          {!cancelled && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('exchange.cancelItem', { code: exchange.code })}
              onClick={onCancel}
            >
              <Ban className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </td>
      )}
    </tr>
  );
}

function CancelForm({ exchange, onClose }: { exchange: Exchange; onClose: () => void }) {
  const { t } = useI18n();
  const { act } = useMutations('currencyExchanges');
  const { register, submit, formState } = useApiForm(z.object({ reason: requiredText(t, 500) }), {
    reason: '',
  });

  const onSubmit = submit(async ({ reason }) => {
    const done = await act((workspaceId) =>
      catalogApi.cancelExchange(workspaceId, exchange.id, reason)
    );
    if (done) toast.success(t('exchange.done'));
    onClose();
  });

  return (
    <Modal title={t('exchange.cancelItem', { code: exchange.code })} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('exchange.cancelHint')}</p>
        <Field
          label={t('exchange.cancelReason')}
          error={formState.errors.reason?.message}
          {...register('reason')}
        />
        <Button type="submit" variant="destructive" fullWidth loading={formState.isSubmitting}>
          {t('exchange.cancel')}
        </Button>
      </form>
    </Modal>
  );
}
