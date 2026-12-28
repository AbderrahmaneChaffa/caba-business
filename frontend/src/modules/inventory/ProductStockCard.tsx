import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { Dotted } from '../../shared/components/Dotted';
import { QueryView } from '../../shared/components/QueryView';
import { useProductStock } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { StockBadge } from './StockBadge';
import { useQuantities } from './useQuantities';

/** Résumé du stock sur la fiche d'un produit. */
export function ProductStockCard({ product }: { product: Product }) {
  const { t } = useI18n();
  const { of, packs } = useQuantities();
  const query = useProductStock(product.id);
  const unit = product.base_unit;

  return (
    <QueryView query={query}>
      {({ on_hand, reserved, in_transit, state }) => (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <bdi className="text-xl font-semibold tabular-nums">{of(on_hand, unit)}</bdi>
              <StockBadge state={state} />
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              <Dotted
                parts={[
                  packs(on_hand, product),
                  !isZero(reserved) && t('stock.reservedQuantity', { amount: of(reserved, unit) }),
                  !isZero(in_transit) &&
                    t('stock.inTransitQuantity', { amount: of(in_transit, unit) }),
                ]}
              />
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to={`/inventory/${product.id}`}>{t('stock.see')}</Link>
          </Button>
        </div>
      )}
    </QueryView>
  );
}
