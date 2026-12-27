import { describe, expect, it } from 'vitest';
import { computeLandedCost } from './landedCost';

const example = { unitPrice: 12, rate: 240, quantity: 200, fees: 180_000, margin: 25 };

describe('computeLandedCost', () => {
  it('répartit les frais et applique la marge sur le prix de vente', () => {
    expect(computeLandedCost(example)).toEqual({
      goods: 2880,
      feesPerUnit: 900,
      cost: 3780,
      price: 5040,
      totalProfit: 252_000,
    });
  });

  it('accepte des frais et une marge nuls', () => {
    expect(computeLandedCost({ ...example, fees: 0, margin: 0 })).toMatchObject({
      cost: 2880,
      price: 2880,
      totalProfit: 0,
    });
  });

  it.each([
    ['quantité nulle', { quantity: 0 }],
    ['marge de 100 %', { margin: 100 }],
    ['valeur négative', { fees: -1 }],
    ['champ vide', { rate: NaN }],
  ])('refuse le calcul : %s', (_, change) => {
    expect(computeLandedCost({ ...example, ...change })).toBeNull();
  });
});
