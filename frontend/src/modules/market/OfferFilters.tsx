import { useEffect, useId, useState } from 'react';
import { clsx } from 'clsx';
import { Button } from '../../shared/components/Button';
import { useMarketInfo, useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { isNegative, parseDecimal } from '../../shared/utils/decimal';

export const FILTERS = ['category', 'min_price', 'max_price', 'in_stock', 'promo'] as const;
type Filter = (typeof FILTERS)[number];
export type Filters = Partial<Record<Filter, string>>;

interface FilterProps {
  filters: Filters;
  onChange: (changes: Partial<Record<Filter, string | undefined>>) => void;
}

/** Filtres de la recherche : à côté des résultats sur ordinateur, dans une fenêtre sur téléphone. */
export function OfferFilters({ filters, onChange }: FilterProps) {
  const { t } = useI18n();
  const { category } = useMarketNames();
  const { data } = useMarketInfo();
  const option = (active: boolean) =>
    clsx(
      'block w-full rounded-lg px-3 py-2 text-start text-sm transition-colors',
      active
        ? 'bg-market-50 font-semibold text-market-800 dark:bg-market-950/60 dark:text-market-300'
        : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
    );

  return (
    <div className="space-y-7">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('market.availability')}</legend>
        <Toggle
          label={t('market.inStockOnly')}
          checked={filters.in_stock === '1'}
          onChange={(checked) => onChange({ in_stock: checked ? '1' : undefined })}
        />
        <Toggle
          label={t('market.promoOnly')}
          checked={filters.promo === '1'}
          onChange={(checked) => onChange({ promo: checked ? '1' : undefined })}
        />
      </fieldset>
      <PriceRange filters={filters} onChange={onChange} />
      <div>
        <h3 className="mb-2 text-sm font-semibold">{t('market.category')}</h3>
        <ul className="-mx-3 space-y-0.5">
          <li>
            <button
              type="button"
              aria-pressed={!filters.category}
              onClick={() => onChange({ category: undefined })}
              className={option(!filters.category)}
            >
              {t('market.allCategories')}
            </button>
          </li>
          {data?.categories.map((item) => (
            <li key={item.slug}>
              <button
                type="button"
                aria-pressed={filters.category === item.slug}
                onClick={() => onChange({ category: item.slug })}
                className={option(filters.category === item.slug)}
              >
                {category(item)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  // La case répond au doigt, sans attendre que les résultats soient prêts
  const [shown, setShown] = useState(checked);
  useEffect(() => setShown(checked), [checked]);
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={shown}
        onChange={(event) => {
          setShown(event.target.checked);
          onChange(event.target.checked);
        }}
        className="h-5 w-5 rounded border-neutral-400 accent-market-700 dark:accent-market-400"
      />
      {label}
    </label>
  );
}

/** Vide si ce n'est pas un prix : une borne illisible ne filtre pas. */
const toPrice = (text: string) => {
  const price = parseDecimal(text);
  return price && !isNegative(price) && price.length <= 12 ? price : '';
};

/** Bornes de prix. Saisies à l'envers, elles sont remises dans l'ordre plutôt que de ne rien trouver. */
function PriceRange({ filters, onChange }: FilterProps) {
  const { t } = useI18n();
  const id = useId();
  const [min, setMin] = useState(filters.min_price ?? '');
  const [max, setMax] = useState(filters.max_price ?? '');
  useEffect(() => setMin(filters.min_price ?? ''), [filters.min_price]);
  useEffect(() => setMax(filters.max_price ?? ''), [filters.max_price]);

  const apply = () => {
    const [low, high] = [toPrice(min), toPrice(max)];
    const reversed = low !== '' && high !== '' && Number(low) > Number(high);
    onChange({
      min_price: (reversed ? high : low) || undefined,
      max_price: (reversed ? low : high) || undefined,
    });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('market.price')}</legend>
        <div className="flex items-end gap-2">
          {(
            [
              ['min', t('market.priceMin'), min, setMin],
              ['max', t('market.priceMax'), max, setMax],
            ] as const
          ).map(([key, label, value, setValue]) => (
            <div key={key} className="min-w-0 flex-1">
              <label
                htmlFor={`${id}-${key}`}
                className="mb-1 block text-xs text-neutral-600 dark:text-neutral-400"
              >
                {label}
              </label>
              <input
                id={`${id}-${key}`}
                inputMode="decimal"
                autoComplete="off"
                dir="ltr"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className="input min-h-11 px-2"
              />
            </div>
          ))}
          <Button type="submit" variant="outline" className="shrink-0 px-3">
            {t('market.apply')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
