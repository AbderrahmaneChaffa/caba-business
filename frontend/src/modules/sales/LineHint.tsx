import { Button } from '../../shared/components/Button';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PriceBasis, Product, SaleHint, SoldLine } from '../../shared/types';
import { add, divide, isNegative, subtract, trimDecimal } from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';
import { MarginText } from './MarginText';
import { marginOf } from './saleMath';

interface LineHintProps {
  product: Product;
  unitId: string;
  hint: SaleHint;
  /** Pièces demandées, dès que la quantité est saisie. */
  base: string | null;
  /** Montant de la ligne, dès qu'elle est complète. */
  total: string | null;
  /** Déjà pris par les lignes précédentes. */
  taken: string;
  cost: string | null;
  onUsePrice: (price: string, basis: PriceBasis) => void;
}

/** Stock restant, dernier prix pratiqué et bénéfice prévu d'une ligne de vente. */
export function LineHint({
  product,
  unitId,
  hint,
  base,
  total,
  taken,
  cost,
  onUsePrice,
}: LineHintProps) {
  const { t } = useI18n();
  const { unitAmount, day } = useAmounts();
  const { of } = useQuantities();
  const { on_hand, track_inventory } = hint;
  const isShort = base !== null && isNegative(subtract(on_hand, add(taken, base)));
  const last = hint.last_sale_to_customer ?? hint.last_sale;
  const price = last && lastPrice(last, unitId, product);

  return (
    <div className="space-y-1.5 text-sm text-neutral-600 dark:text-neutral-400">
      {track_inventory && (
        <p className={isShort ? 'font-medium text-loss-700 dark:text-loss-400' : undefined}>
          {t(isShort ? 'sale.stockShort' : 'sale.inStock', {
            amount: of(on_hand, product.base_unit),
          })}
        </p>
      )}
      {last && price && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            {t(hint.last_sale_to_customer ? 'sale.lastPriceTo' : 'sale.lastPrice', {
              amount: `${unitAmount(price.amount)} / ${price.symbol}`,
              date: day(last.sale.sale_date),
            })}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onUsePrice(trimDecimal(price.amount), price.basis)}
          >
            {t('sale.usePrice')}
          </Button>
        </p>
      )}
      {total !== null && cost !== null && <MarginText margin={marginOf(total, cost)} />}
    </div>
  );
}

/** Prix net obtenu la dernière fois : dans l'unité de la ligne si c'est la même, sinon à la pièce. */
function lastPrice(line: SoldLine, unitId: string, product: Product) {
  if (line.unit_id === unitId || unitId === product.base_unit_id) {
    const isSame = line.unit_id === unitId;
    return {
      amount: isSame ? divide(line.line_total, line.quantity, 6) : line.price_per_base_unit,
      basis: 'unit' as const,
      symbol: isSame ? line.unit.symbol : product.base_unit.symbol,
    };
  }
  return {
    amount: line.price_per_base_unit,
    basis: 'base' as const,
    symbol: product.base_unit.symbol,
  };
}
