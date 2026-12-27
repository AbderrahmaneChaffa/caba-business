import type { AllocationMethod } from '../../shared/types';
import { isZero, parseDecimal } from '../../shared/utils/decimal';

export interface AllocationValue {
  method: AllocationMethod;
  /** Parts tapées, par ligne d'achat. N'ont d'effet qu'avec « manual ». */
  parts: Record<string, string>;
}

/** Ce que l'API attend. Une part laissée vide vaut zéro. */
export const allocationPayload = ({ method, parts }: AllocationValue) => ({
  allocation_type: method,
  ...(method === 'manual' && {
    parts: Object.entries(parts)
      .map(([purchase_item_id, text]) => ({ purchase_item_id, amount: parseDecimal(text) ?? '0' }))
      .filter(({ amount }) => !isZero(amount)),
  }),
});
