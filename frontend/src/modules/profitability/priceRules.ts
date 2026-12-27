import { isNegative, isZero, parseDecimal, subtract } from '../../shared/utils/decimal';

/** Marge saisie, si l'API peut l'accepter : de 1 à 95 %, avec deux décimales au plus. */
export function marginIn(text: string): string | null {
  const margin = parseDecimal(text);
  return margin !== null &&
    /^\d+(\.\d{1,2})?$/.test(margin) &&
    !isNegative(subtract(margin, '1')) &&
    !isNegative(subtract('95', margin))
    ? margin
    : null;
}

/** Coût saisi, au millionième près. */
export function costIn(text: string): string | null {
  const cost = parseDecimal(text);
  return cost !== null && !isZero(cost) && /^\d{1,9}(\.\d{1,6})?$/.test(cost) ? cost : null;
}
