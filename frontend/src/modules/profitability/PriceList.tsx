import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Dotted } from '../../shared/components/Dotted';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { usePriceList } from '../../shared/hooks/useProfitability';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PRICE_STATES, type PricedArticle } from '../../shared/types';
import { PriceSettingsForm } from './PriceSettingsForm';
import { priceLink } from './priceLink';
import { useShares } from '../../shared/hooks/useShares';

const muted = 'text-neutral-600 dark:text-neutral-400';
const BADGES: Record<PricedArticle['state'], string> = {
  loss: 'badge-destructive',
  low: 'badge-warning',
  missing: 'badge-secondary',
  ok: 'badge-success',
};

/** Prix en vigueur de chaque produit, d'abord ceux qui font perdre de l'argent. */
export function PriceList() {
  const { t } = useI18n();
  const can = usePermissions();
  const share = useShares();
  const { get, set, page } = useListParams();
  const [editing, setEditing] = useState(false);
  const search = get('search');
  const state = get('state');
  const query = usePriceList({ search, state, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <SearchField label={t('price.search')} value={search ?? ''} onSearch={onSearch} />
        <select
          aria-label={t('price.states')}
          value={state ?? ''}
          onChange={(event) => set({ state: event.target.value })}
          className="input h-11 w-auto min-w-0 max-w-full py-0"
        >
          <option value="">{t('price.state.all')}</option>
          {PRICE_STATES.map((value) => (
            <option key={value} value={value}>
              {t(`price.state.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <QueryView query={query}>
        {({ data: rows, meta, counts, settings }) => (
          <>
            {editing && <PriceSettingsForm settings={settings} onClose={() => setEditing(false)} />}
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p>
                {t('price.settings', {
                  rate: share(settings.target_margin),
                  label: t(`price.rounding.${settings.rounding}`),
                })}
              </p>
              {can('manage_price_suggestions') && (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  {t('common.edit')}
                </Button>
              )}
            </div>
            {!state && !search && counts.loss > 0 && (
              <Alert
                tone="error"
                action={
                  <Button size="sm" variant="outline" onClick={() => set({ state: 'loss' })}>
                    {t('common.view')}
                  </Button>
                }
              >
                {t('price.count.loss', { count: counts.loss })}
              </Alert>
            )}
            {!state && !search && counts.low + counts.missing > 0 && (
              <p className={`text-sm ${muted}`}>
                <Dotted
                  parts={(['low', 'missing'] as const).map(
                    (name) =>
                      counts[name] > 0 && (
                        <button
                          key={name}
                          type="button"
                          className="underline"
                          onClick={() => set({ state: name })}
                        >
                          {t(`price.count.${name}`, { count: counts[name] })}
                        </button>
                      )
                  )}
                />
              </p>
            )}
            {rows.length === 0 ? (
              search || state ? (
                <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
              ) : (
                <EmptyState title={t('price.empty')}>{t('price.emptyHint')}</EmptyState>
              )
            ) : (
              <>
                <div className="card overflow-hidden">
                  <table className="table">
                    <thead className="table-header">
                      <tr>
                        <th className="table-head">{t('price.product')}</th>
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('price.unitCost')}
                        </th>
                        <th className="table-head text-end">{t('price.prices')}</th>
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('profitability.margin')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <Row key={`${row.product.id}|${row.variant?.id ?? ''}`} row={row} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={meta} onPage={(next) => set({ page: next })} />
              </>
            )}
          </>
        )}
      </QueryView>
    </div>
  );
}

function Row({ row }: { row: PricedArticle }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const share = useShares();
  const { unitAmount } = useAmounts();
  const cost = (
    <>
      {row.unit_cost_dzd === null ? t('price.noCost') : <bdi>{unitAmount(row.unit_cost_dzd)}</bdi>}
      {row.is_estimated && ` (${t('price.estimated')})`}
    </>
  );
  // Sans coût connu, une marge ne veut rien dire
  const margin = row.margin_percentage !== null && (
    <bdi className="tabular-nums">{share(row.margin_percentage)}</bdi>
  );
  const badge = (row.state !== 'ok' || row.margin_percentage !== null) && (
    <span className={BADGES[row.state]}>{t(`price.state.${row.state}`)}</span>
  );

  return (
    <tr className="table-row last:border-0">
      <td className="table-data">
        <Link
          to={priceLink(row.product.id, row.variant?.id)}
          className="break-words font-medium hover:underline"
        >
          {names.product(row.product)}
        </Link>
        <span className={`mt-0.5 block ${muted}`}>
          <Dotted parts={[row.product.code, row.variant?.name]} />
        </span>
        <span className={`mt-0.5 block sm:hidden ${muted}`}>
          {t('profitability.cost')} : {cost}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
          {badge}
          {margin}
        </span>
      </td>
      <td className="table-data hidden whitespace-nowrap text-end tabular-nums sm:table-cell">
        {cost}
      </td>
      <td className="table-data text-end tabular-nums">
        {row.prices.length === 0
          ? '—'
          : row.prices.map(({ unit_id, symbol, price }) => (
              <bdi key={unit_id} className="block whitespace-nowrap">
                {unitAmount(price)} / {symbol}
              </bdi>
            ))}
      </td>
      <td className="table-data hidden text-end sm:table-cell">
        {margin && <span className="block">{margin}</span>}
        {badge}
      </td>
    </tr>
  );
}
