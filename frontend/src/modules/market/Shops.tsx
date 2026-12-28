import { FilterCombobox } from '../../shared/components/Filters';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useListParams } from '../../shared/hooks/useListParams';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ShopGrid } from './ShopCard';
import { useMarketTitle, useShops } from './useMarket';

export function Shops() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const names = useMarketNames();
  // « search » appartient à la recherche de l'en-tête, qui porte sur les produits
  const query = useShops({ search: get('name'), wilaya: get('wilaya'), page });
  useMarketTitle(t('market.shops'));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
        {t('market.shops')}
      </h1>
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('market.searchShop')}
          value={get('name') ?? ''}
          onSearch={(name) => set({ name })}
        />
        <FilterCombobox
          label={t('store.wilaya')}
          all={t('market.allWilayas')}
          value={get('wilaya')}
          source={names.source}
          options={names.wilayaOptions}
          onChange={(wilaya) => set({ wilaya })}
        />
      </div>
      <QueryView query={query}>
        {({ data, meta }) => (
          <div className="space-y-8">
            {data.length === 0 ? (
              <p className="py-12 text-center text-neutral-600 dark:text-neutral-400">
                {t(get('name') || get('wilaya') ? 'market.noShop' : 'market.nothingYetText')}
              </p>
            ) : (
              <section aria-labelledby="shops-found">
                <h2 id="shops-found" className="sr-only">
                  {t('market.results')}
                </h2>
                <ShopGrid shops={data} />
              </section>
            )}
            <Pagination meta={meta} onPage={(next) => set({ page: next })} />
          </div>
        )}
      </QueryView>
    </div>
  );
}
