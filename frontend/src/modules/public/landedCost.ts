export interface LandedCostInput {
  /** Prix d'achat unitaire, en devise. */
  unitPrice: number;
  /** Dinars payés pour une unité de devise. */
  rate: number;
  quantity: number;
  /** Frais totaux du lot, en dinars. */
  fees: number;
  /** Marge visée, en pourcentage du prix de vente. */
  margin: number;
}

export interface LandedCost {
  goods: number;
  feesPerUnit: number;
  cost: number;
  price: number;
  totalProfit: number;
}

/**
 * Coût de revient d'un lot d'un seul article. Renvoie null si le calcul n'a pas de sens
 * (valeur manquante ou négative, quantité nulle, marge de 100 % ou plus).
 */
export function computeLandedCost({
  unitPrice,
  rate,
  quantity,
  fees,
  margin,
}: LandedCostInput): LandedCost | null {
  const values = [unitPrice, rate, quantity, fees, margin];
  if (
    values.some((value) => !Number.isFinite(value) || value < 0) ||
    quantity === 0 ||
    margin >= 100
  )
    return null;

  const goods = unitPrice * rate;
  const feesPerUnit = fees / quantity;
  const cost = goods + feesPerUnit;
  const price = cost / (1 - margin / 100);
  return { goods, feesPerUnit, cost, price, totalProfit: (price - cost) * quantity };
}
