import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Modal } from '../../shared/components/Modal';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SortSelect } from '../../shared/components/SortSelect';
import { useListParams } from '../../shared/hooks/useListParams';
import { useMarketNames, useMarketInfo } from '../../shared/hooks/useMarketInfo';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import { OfferGrid, OfferSkeletons } from './OfferCard';
import { FILTERS, OfferFilters, type Filters } from './OfferFilters';
import { useMarketTitle, useOffers } from './useMarket';

const SORTS = ['newest', 'price', '-price', 'popular'] as const;
const sortLabel = (sort: string) => `market.sort.${sort}` as MessageId;

/** Résultats d'une recherche, d'une catégorie ou des promotions. Tout est dans l'adresse : elle se partage. */
export function OfferSearch() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const { category } = useMarketNames();
  const { data: info } = useMarketInfo();
  const [open, setOpen] = useState(false);

  const search = get('search');
  const filters: Filters = Object.fromEntries(
    FILTERS.flatMap((name) => (get(name) ? [[name, get(name)]] : []))
  );
  const query = useOffers({ ...filters, search, sort: get('sort'), page });
  const current = info?.categories.find(({ slug }) => slug === filters.category);
  const title = search
    ? t('market.resultsFor', { name: search })
    : current
      ? category(current)
      : t(filters.promo ? 'market.promotions' : 'market.allProducts');
  useMarketTitle(title);

  const count = Object.keys(filters).length;
  const clear = () => set(Object.fromEntries(FILTERS.map((name) => [name, undefined])));

  return (
    <div className="lg:grid lg:grid-cols-[15rem_1fr] lg:gap-10">
      <aside aria-label={t('market.filters')} className="hidden lg:block">
        <OfferFilters filters={filters} onChange={set} />
      </aside>

      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
              {title}
            </h1>
            <p role="status" className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {query.data && t('market.count', { count: query.data.meta.total })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="lg:hidden" onClick={() => setOpen(true)}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {count > 0 ? t('market.filtersCount', { count }) : t('market.filters')}
            </Button>
            <SortSelect
              value={get('sort')}
              onChange={(sort) => set({ sort })}
              options={(search ? ['relevance', ...SORTS] : SORTS).map((value) => ({
                value,
                label: t(sortLabel(value)),
              }))}
            />
          </div>
        </div>

        {count > 0 && <ActiveFilters filters={filters} onChange={set} onClear={clear} />}

        {query.isPending ? (
          <OfferSkeletons />
        ) : (
          <QueryView query={query}>
            {({ data, meta }) => (
              <div className={query.isPlaceholderData ? 'opacity-60' : undefined}>
                {meta.is_approximate && (
                  <Alert tone="info" className="mb-6">
                    {t('market.approximate')}
                  </Alert>
                )}
                {data.length === 0 ? (
                  <NoResult onClear={count > 0 ? clear : undefined} />
                ) : (
                  <>
                    <h2 className="sr-only">{t('market.results')}</h2>
                    <OfferGrid offers={data} />
                  </>
                )}
                <div className="mt-10">
                  <Pagination
                    meta={meta}
                    onPage={(next) => {
                      set({ page: next });
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                  />
                </div>
              </div>
            )}
          </QueryView>
        )}
      </div>

      {open && (
        <Modal title={t('market.filters')} onClose={() => setOpen(false)}>
          <OfferFilters filters={filters} onChange={set} />
          <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 border-t bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900">
            <Button variant="market" fullWidth onClick={() => setOpen(false)}>
              {t('market.showResults', { count: query.data?.meta.total ?? 0 })}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function NoResult({ onClear }: { onClear: (() => void) | undefined }) {
  const { t } = useI18n();
  return (
    <div className="py-12 text-center">
      <p className="text-lg font-semibold">{t('market.noResult')}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
        {t(onClear ? 'market.noResultFilters' : 'market.noResultText')}
      </p>
      {onClear && (
        <Button variant="outline" className="mt-5" onClick={onClear}>
          {t('market.clearFilters')}
        </Button>
      )}
    </div>
  );
}

/** Rappel des filtres actifs, chacun avec sa croix : sur téléphone, le panneau est fermé. */
function ActiveFilters({
  filters,
  onChange,
  onClear,
}: {
  filters: Filters;
  onChange: (changes: Record<string, undefined>) => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const { category } = useMarketNames();
  const { data } = useMarketInfo();
  const current = data?.categories.find(({ slug }) => slug === filters.category);
  const label = {
    category: current ? category(current) : (filters.category ?? ''),
    min_price: t('market.priceAbove', { amount: amount(filters.min_price ?? '0') }),
    max_price: t('market.priceBelow', { amount: amount(filters.max_price ?? '0') }),
    in_stock: t('market.inStockOnly'),
    promo: t('market.promoOnly'),
  };

  return (
    <ul aria-label={t('market.activeFilters')} className="flex flex-wrap items-center gap-2">
      {FILTERS.filter((name) => filters[name]).map((name) => (
        <li key={name}>
          <button
            type="button"
            aria-label={t('market.removeFilter', { name: label[name] })}
            onClick={() => onChange({ [name]: undefined })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-market-50 px-3 text-sm font-medium text-market-800 hover:bg-market-100 dark:bg-market-950/60 dark:text-market-300 dark:hover:bg-market-900"
          >
            {label[name]}
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={onClear}
          className="min-h-9 rounded px-2 text-sm text-neutral-600 underline-offset-2 hover:underline dark:text-neutral-400"
        >
          {t('market.clearFilters')}
        </button>
      </li>
    </ul>
  );
}
