import { Link } from 'react-router-dom';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePriceHistory } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product } from '../../shared/types';

/** Prix obtenus à chaque achat, ramenés à la pièce pour se comparer. */
export function PriceHistory({ product }: { product: Product }) {
  const { t } = useI18n();
  const { unitAmount, quantity, day } = useAmounts();
  const query = usePriceHistory(product.id);
  const symbol = product.base_unit.symbol;

  return (
    <DetailSection id="price-history" title={t('purchase.priceHistory')}>
      <QueryView query={query}>
        {({ data, purchases }) =>
          data.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('purchase.noPriceHistory')}
            </p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.map((item) => {
                const purchase = purchases[item.purchase_id];
                if (!purchase) return null;
                return (
                  <li key={item.id} className="flex items-start justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <Link
                        to={`/purchases/${purchase.id}`}
                        className="break-words font-medium hover:underline"
                      >
                        {purchase.supplier.name}
                      </Link>
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                        {day(purchase.order_date)} ·{' '}
                        <bdi>
                          {quantity(item.quantity_base)} {symbol}
                        </bdi>
                        {item.variant && ` · ${item.variant.name}`}
                      </span>
                    </span>
                    <span className="text-end tabular-nums">
                      <bdi className="block whitespace-nowrap font-medium">
                        {unitAmount(item.cost_per_base_unit, purchase.currency)} / {symbol}
                      </bdi>
                      {purchase.currency !== 'DZD' && (
                        <bdi className="block whitespace-nowrap text-sm text-neutral-600 dark:text-neutral-400">
                          {unitAmount(item.cost_per_base_unit_dzd)} / {symbol}
                        </bdi>
                      )}
                      {item.landed_cost_per_unit_dzd && (
                        <bdi className="block whitespace-nowrap text-sm font-medium">
                          {t('landed.landed', {
                            amount: unitAmount(item.landed_cost_per_unit_dzd),
                          })}
                        </bdi>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
