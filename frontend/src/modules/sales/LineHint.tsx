import { useEffect } from 'react';
import { Button } from '../../shared/components/Button';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PriceBasis, Product, SaleHint, SoldLine, Unit } from '../../shared/types';
import {
  add,
  divide,
  isNegative,
  isZero,
  parseDecimal,
  subtract,
  trimDecimal,
} from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';
import { MarginText } from './MarginText';
import { decidedPrice, marginOf } from './saleMath';
import type { LineValues } from '../purchases/lineValues';

interface LineHintProps {
  product: Product;
  line: LineValues;
  unit: Unit | undefined;
  hint: SaleHint;
  /** Pièces demandées, dès que la quantité est saisie. */
  base: string | null;
  /** Montant de la ligne, dès qu'elle est complète. */
  total: string | null;
  /** Déjà pris par les lignes précédentes. */
  taken: string;
  cost: string | null;
  onUsePrice: (price: string, basis: PriceBasis) => void;
  /** Proposition faite sans que personne ne l'ait demandée. Prix null : celui de la ligne reste. */
  onOffer: (article: string, price: string | null, basis: PriceBasis) => void;
}

/** Stock restant, prix décidé, dernier prix pratiqué et bénéfice prévu d'une ligne de vente. */
export function LineHint({
  product,
  line,
  unit,
  hint,
  base,
  total,
  taken,
  cost,
  onUsePrice,
  onOffer,
}: LineHintProps) {
  const { t } = useI18n();
  const { unitAmount, day } = useAmounts();
  const { of } = useQuantities();
  const { on_hand, reserved, track_inventory } = hint;
  // Ce qu'attendent des acheteurs en ligne ne peut pas être vendu ici
  const free = isNegative(subtract(on_hand, reserved)) ? '0' : subtract(on_hand, reserved);
  const isShort = base !== null && isNegative(subtract(free, add(taken, base)));
  const last = hint.last_sale_to_customer ?? hint.last_sale;
  const price = last && lastPrice(last, line.unit_id, product);

  const decided = decidedPrice(hint.prices, line.unit_id, product.base_unit_id);
  const isUsed =
    decided !== null &&
    decided.basis === line.price_basis &&
    trimDecimal(parseDecimal(line.unit_price)) === decided.price;

  // Un article qui n'a pas de prix reçoit une fois le prix décidé. En changer remplace le prix proposé,
  // jamais celui que la personne a saisi ; l'effacer ne le fait pas revenir.
  const article = `${line.product_id}|${line.variant_id}|${line.unit_id}`;
  useEffect(() => {
    if (line.offer?.article === article) return;
    const wasOffered = !!line.offer?.price && line.unit_price === line.offer.price;
    const isFree = !line.unit_price.trim() || wasOffered;
    if (isFree && decided) onOffer(article, decided.price, decided.basis);
    else onOffer(article, wasOffered ? '' : null, 'unit');
  });

  return (
    <div className="space-y-1.5 text-sm text-neutral-600 dark:text-neutral-400">
      {track_inventory && (
        <p className={isShort ? 'font-medium text-loss-700 dark:text-loss-400' : undefined}>
          {t(isShort ? 'sale.stockShort' : 'sale.inStock', {
            amount: of(free, product.base_unit),
          })}
          {!isZero(reserved) && (
            <span className="block font-normal">
              {t('stock.reservedQuantity', { amount: of(reserved, product.base_unit) })}
            </span>
          )}
        </p>
      )}
      {decided && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            {t('price.decided', {
              amount: `${unitAmount(decided.price)} / ${
                (decided.basis === 'unit' && unit?.symbol) || product.base_unit.symbol
              }`,
            })}
          </span>
          {!isUsed && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onUsePrice(decided.price, decided.basis)}
            >
              {t('sale.usePrice')}
            </Button>
          )}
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
