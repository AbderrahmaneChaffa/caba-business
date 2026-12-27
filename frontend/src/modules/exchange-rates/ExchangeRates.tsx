import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { catalogApi, queryKeys } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useAll, useMutations, usePage, useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ExchangeRate } from '../../shared/types';
import { todayIn } from '../../shared/utils/forms';
import { Converter } from './Converter';
import { RateForm } from './RateForm';

export function ExchangeRates() {
  const { t } = useI18n();
  const can = usePermissions();
  // Devise et date présélectionnées dans la fenêtre d'ajout ; null : fenêtre fermée
  const [adding, setAdding] = useState<{ currencyId: string; date?: string } | null>(null);
  const canManage = can('manage_exchange_rates');
  usePageTitle('module.exchangeRates');

  return (
    <div className="space-y-8">
      <PageHeader
        title={t('module.exchangeRates')}
        subtitle={t('rate.subtitle')}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/reference?tab=currencies">{t('reference.currencies')}</Link>
            </Button>
            {canManage && (
              <Button onClick={() => setAdding({ currencyId: '' })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('rate.add')}
              </Button>
            )}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <CurrentRates
          onAdd={canManage ? (currencyId, date) => setAdding({ currencyId, date }) : undefined}
        />
        <Converter />
      </div>
      <History canManage={canManage} />
      {adding && <RateForm {...adding} onClose={() => setAdding(null)} />}
    </div>
  );
}

function useRateFormat() {
  const { formatNumber, formatDate } = useI18n();
  return {
    rate: (rate: string) => formatNumber(Number(rate), { maximumFractionDigits: 8 }),
    day: (date: string) => formatDate(date, { dateStyle: 'medium', timeZone: 'UTC' }),
  };
}

function CurrentRates({
  onAdd,
}: {
  onAdd: ((currencyId: string, date: string) => void) | undefined;
}) {
  const { t, formatNumber } = useI18n();
  const names = useReferenceNames();
  const format = useRateFormat();
  const workspaceId = useWorkspaceId();
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const [chosen, setDate] = useState('');
  const date = chosen || today;
  const query = useQuery({
    queryKey: queryKeys.business(workspaceId, 'exchangeRates', 'current', date),
    queryFn: () => catalogApi.currentRates(workspaceId, date),
    placeholderData: (previous, last) => (last?.queryKey[1] === workspaceId ? previous : undefined),
  });

  return (
    <section aria-labelledby="current-rates" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="current-rates" className="font-semibold">
            {t('rate.current')}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('rate.currentHint')}
          </p>
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1.5 block">{t('rate.onDate')}</span>
          <input
            type="date"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="input h-11 w-auto"
          />
        </label>
      </div>
      <div className="mt-3">
        <QueryView query={query}>
          {({ data }) => (
            <ul
              // Taux de la date précédente, en attendant ceux de la date choisie
              aria-busy={query.isPlaceholderData}
              className="divide-y divide-neutral-200 aria-busy:opacity-50 dark:divide-neutral-800"
            >
              {data.map(({ currency, rate, official, gap_percent }) => (
                <li
                  key={currency.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
                >
                  <span>
                    <strong className="font-semibold">{currency.code}</strong>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      {names.currency(currency)}
                    </span>
                  </span>
                  {rate ? (
                    <span className="text-end">
                      <bdi className="font-semibold">
                        {format.rate(rate.rate)} {t('common.dzd')}
                      </bdi>
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                        {t(`rate.type.${rate.rate_type}`)} · {format.day(rate.rate_date)}
                      </span>
                      {official && gap_percent !== null && (
                        <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                          {t('rate.gap', {
                            official: format.rate(official.rate),
                            gap: formatNumber(Number(gap_percent), {
                              maximumFractionDigits: 2,
                              signDisplay: 'exceptZero',
                            }),
                          })}
                        </span>
                      )}
                    </span>
                  ) : onAdd ? (
                    <Button variant="outline" size="sm" onClick={() => onAdd(currency.id, date)}>
                      {t('rate.enter', { currency: currency.code })}
                    </Button>
                  ) : (
                    <span className="text-sm text-neutral-500">{t('rate.none')}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </QueryView>
      </div>
    </section>
  );
}

function History({ canManage }: { canManage: boolean }) {
  const { t } = useI18n();
  const format = useRateFormat();
  const { get, set, page } = useListParams();
  const currency = get('currency_id');
  const type = get('rate_type');
  const from = get('from');
  const to = get('to');
  const filtered = [currency, type, from, to].some(Boolean);
  const currencies = useAll('currencies');
  const { remove } = useMutations('exchangeRates');
  const query = usePage('exchangeRates', {
    currency_id: currency,
    rate_type: type,
    from,
    to,
    page,
  });

  return (
    <section aria-labelledby="rate-history" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="rate-history" className="font-semibold">
            {t('rate.history')}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('rate.historyHint')}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label={t('common.currency')}
            value={currency ?? ''}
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
          <select
            aria-label={t('rate.type')}
            value={type ?? ''}
            onChange={(event) => set({ rate_type: event.target.value })}
            className="input h-11 w-auto py-0"
          >
            <option value="">{t('rate.allTypes')}</option>
            {(['actual', 'official', 'custom'] as const).map((value) => (
              <option key={value} value={value}>
                {t(`rate.type.${value}`)}
              </option>
            ))}
          </select>
          {(['from', 'to'] as const).map((bound) => (
            <label key={bound} className="flex items-center gap-2 text-sm">
              {t(`common.${bound}`)}
              <input
                type="date"
                value={get(bound) ?? ''}
                onChange={(event) => set({ [bound]: event.target.value })}
                className="input h-11 w-auto"
              />
            </label>
          ))}
        </div>
      </div>
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            <EmptyState title={t(filtered ? 'common.noResult' : 'rate.empty')}>
              {t(filtered ? 'common.noResultHint' : 'rate.emptyHint')}
            </EmptyState>
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('common.date')}</th>
                      <th className="table-head">{t('rate.rate')}</th>
                      <th className="table-head hidden sm:table-cell">{t('rate.type')}</th>
                      <th className="table-head hidden lg:table-cell">{t('rate.source')}</th>
                      <th className="table-head hidden lg:table-cell">{t('rate.author')}</th>
                      {canManage && (
                        <th className="table-head">
                          <span className="sr-only">{t('common.actions')}</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((rate: ExchangeRate) => {
                      const code = rate.currency?.code ?? '';
                      return (
                        <tr key={rate.id} className="table-row last:border-0">
                          <td className="table-data">
                            {format.day(rate.rate_date)}
                            <span className="block text-neutral-500 dark:text-neutral-400 sm:hidden">
                              {t(`rate.type.${rate.rate_type}`)}
                            </span>
                          </td>
                          <td className="table-data font-medium">
                            <bdi>
                              1 {code} = {format.rate(rate.rate)} {t('common.dzd')}
                            </bdi>
                            {rate.trip && (
                              <Link
                                to={`/trips/${rate.trip.id}`}
                                className="block font-normal underline"
                              >
                                {rate.trip.name}
                              </Link>
                            )}
                          </td>
                          <td className="table-data hidden sm:table-cell">
                            {t(`rate.type.${rate.rate_type}`)}
                          </td>
                          <td className="table-data hidden max-w-xs break-words lg:table-cell">
                            {[rate.source, rate.notes].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td className="table-data hidden lg:table-cell">
                            {rate.created_by ?? '—'}
                          </td>
                          {canManage && (
                            <td className="table-data w-0 text-end">
                              {!rate.from_operation && (
                                <DeleteButton
                                  compact
                                  name={`${code}, ${format.day(rate.rate_date)}`}
                                  consequence={t('rate.deleteHint')}
                                  onDelete={() => remove(rate.id)}
                                />
                              )}
                            </td>
                          )}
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
    </section>
  );
}
