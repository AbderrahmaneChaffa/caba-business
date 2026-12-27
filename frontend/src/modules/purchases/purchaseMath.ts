import type { PriceBasis, Product, PurchaseItem, Unit } from '../../shared/types';
import {
  add,
  divide,
  isNegative,
  isZero,
  multiply,
  parseDecimal,
  round,
  subtract,
  trimDecimal,
} from '../../shared/utils/decimal';

/*
 * Aperçu des totaux pendant la saisie. Mêmes règles que TotalsCalculator côté serveur, qui reste
 * seul à décider des montants enregistrés.
 */

export interface LineInput {
  quantity: string;
  unit_price: string;
  price_basis: PriceBasis;
  discount: string;
  discount_type: 'percent' | 'amount';
}

/** Contenu d'une unité d'achat, en unités de base du produit. Null si rien ne le définit. */
export function unitFactor(product: Product, unit: Unit | undefined): string | null {
  if (!unit) return null;
  if (unit.id === product.base_unit_id) return '1';
  const packaging = product.packagings.find(({ unit_id }) => unit_id === unit.id);
  if (packaging) return packaging.quantity;
  const base = product.base_unit;
  return unit.type === base.type && unit.base_factor && base.base_factor
    ? divide(unit.base_factor, base.base_factor, 12)
    : null;
}

const amountOf = (text: string) => (text.trim() ? parseDecimal(text) : '0');

/** Quantité d'une ligne en unités de base, connue avant son prix. */
export function lineBase(line: Pick<LineInput, 'quantity'>, factor: string | null) {
  const quantity = parseDecimal(line.quantity);
  if (!quantity || factor === null) return null;
  const base = round(multiply(quantity, factor), 6);
  return isZero(base) ? null : base;
}

/** Quantité en unités de base et montant net d'une ligne. Null tant que la ligne est incomplète. */
export function linePreview(line: LineInput, factor: string | null) {
  const quantity = parseDecimal(line.quantity);
  const price = parseDecimal(line.unit_price);
  const discount = amountOf(line.discount);
  const base = lineBase(line, factor);
  if (!quantity || !price || discount === null || base === null) return null;

  const gross = round(
    line.price_basis === 'total'
      ? price
      : multiply(price, line.price_basis === 'unit' ? quantity : base),
    6
  );
  const total = subtract(
    gross,
    line.discount_type === 'percent'
      ? divide(multiply(gross, discount), '100', 6)
      : round(discount, 6)
  );
  return isNegative(total) ? null : { base, total };
}

export interface ChargesInput {
  discount_amount: string;
  shipping_cost: string;
  tax_amount: string;
  other_charges: string;
}

/** Totaux de l'achat, ou null si un montant est illisible ou si la remise dépasse la marchandise. */
export function purchasePreview(lineTotals: string[], charges: ChargesInput, rate: string | null) {
  const subtotal = add('0.000000', ...lineTotals);
  const discount = amountOf(charges.discount_amount);
  const extra = [charges.shipping_cost, charges.tax_amount, charges.other_charges].map(amountOf);
  if (discount === null || extra.some((amount) => amount === null)) return null;
  if (isNegative(subtract(subtotal, discount))) return null;

  const total = round(subtract(add(subtotal, ...(extra as string[])), discount), 6);
  return { subtotal, total, dzd: rate ? round(multiply(total, rate), 6) : null };
}

/** Ce qui n'est ni arrivé, ni déclaré manquant, en unités de base. */
export const remainingOf = (item: PurchaseItem) =>
  subtract(subtract(item.quantity_base, item.quantity_received), item.quantity_missing);

/** Le même reste dans l'unité de l'achat, ou en unités de base si un carton est entamé. */
export function remainingIn(item: PurchaseItem) {
  const remaining = remainingOf(item);
  const content = divide(item.quantity_base, item.quantity, 6);
  const packs = trimDecimal(divide(remaining, content, 6));
  const isWhole = !packs.includes('.') && isZero(subtract(multiply(packs, content), remaining));
  return isWhole
    ? { quantity: packs, unit_id: item.unit_id }
    : { quantity: remaining, unit_id: item.product?.base_unit_id ?? item.unit_id };
}
