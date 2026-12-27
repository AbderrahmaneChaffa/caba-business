import type { Margin, PriceBasis, SaleHint } from '../../shared/types';
import {
  add,
  divide,
  isNegative,
  isZero,
  multiply,
  subtract,
  trimDecimal,
} from '../../shared/utils/decimal';

/*
 * Aperçu du bénéfice pendant la saisie. Le serveur refait ces calculs à la confirmation, au coût exact
 * des pièces qui sortent réellement.
 */

const min = (a: string, b: string) => (isNegative(subtract(a, b)) ? a : b);

/**
 * Coût des pièces qui sortiraient : les plus anciennes d'abord, après celles que prennent déjà les
 * lignes précédentes. Null si le stock ne suffit pas.
 */
export function costOf(lots: NonNullable<SaleHint['lots']>, taken: string, quantity: string) {
  let [skip, left, cost] = [taken, quantity, '0'];
  for (const { quantity: available, unit_cost_dzd } of lots) {
    const skipped = min(skip, available);
    skip = subtract(skip, skipped);
    const used = min(left, subtract(available, skipped));
    left = subtract(left, used);
    cost = add(cost, multiply(used, unit_cost_dzd));
    if (isZero(left)) return cost;
  }
  return null;
}

/** Prix décidé par l'entreprise pour cette unité ; à défaut celui de la pièce, compté à la pièce. */
export function decidedPrice(
  prices: SaleHint['prices'],
  unitId: string,
  baseUnitId: string
): { price: string; basis: PriceBasis } | null {
  const of = (id: string) => prices.find(({ unit_id }) => unit_id === id)?.price;
  const own = of(unitId);
  if (own) return { price: trimDecimal(own), basis: 'unit' };
  const piece = of(baseUnitId);
  return piece ? { price: trimDecimal(piece), basis: 'base' } : null;
}

/** Bénéfice, rapporté au prix de vente puis au coût. */
export function marginOf(revenue: string, cost: string): Margin {
  const profit = subtract(revenue, cost);
  const share = (base: string) => (isZero(base) ? null : divide(multiply(profit, '100'), base, 2));
  return {
    gross_profit: profit,
    margin_percentage: share(revenue),
    markup_percentage: share(cost),
  };
}
