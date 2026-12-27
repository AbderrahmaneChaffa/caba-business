import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { usePriceAdvice } from '../../shared/hooks/useProfitability';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product, Unit } from '../../shared/types';
import { MarginText } from '../sales/MarginText';
import { priceLink } from './priceLink';

/** Prix décidés d'un produit, sur sa fiche. */
export function ProductPrices({ product, units }: { product: Product; units: Unit[] }) {
  const { t } = useI18n();
  const canDecide = usePermissions()('manage_price_suggestions');
  const { unitAmount } = useAmounts();
  const query = usePriceAdvice(product.id, '');
  const symbolOf = (id: string) => units.find((unit) => unit.id === id)?.symbol;

  return (
    <DetailSection
      id="product-prices"
      title={t('price.title')}
      actions={
        <Button asChild variant="outline" size="sm">
          <Link to={priceLink(product.id)}>{t(canDecide ? 'price.open' : 'common.view')}</Link>
        </Button>
      }
    >
      <QueryView query={query}>
        {({ units: rows }) => {
          const decided = rows.filter(({ price }) => price !== null);
          return decided.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('price.none')}</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {decided.map(
                ({ unit_id, price, gross_profit, margin_percentage, markup_percentage }) => (
                  <li key={unit_id} className="text-sm">
                    <bdi className="block text-lg font-semibold tabular-nums">
                      {unitAmount(price ?? '0')} / {symbolOf(unit_id)}
                    </bdi>
                    {gross_profit !== undefined && (
                      <MarginText
                        margin={{
                          gross_profit,
                          margin_percentage: margin_percentage ?? null,
                          markup_percentage: markup_percentage ?? null,
                        }}
                      />
                    )}
                  </li>
                )
              )}
            </ul>
          );
        }}
      </QueryView>
    </DetailSection>
  );
}
