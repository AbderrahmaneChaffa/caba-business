import { describe, expect, it } from 'vitest';
import { product, unit } from '../../test/catalogData';
import { linePreview, purchasePreview, unitFactor, type LineInput } from './purchaseMath';

const line = (overrides: Partial<LineInput> = {}): LineInput => ({
  quantity: '10',
  unit_price: '10',
  price_basis: 'unit',
  discount: '',
  discount_type: 'percent',
  ...overrides,
});
const NO_CHARGE = { discount_amount: '', shipping_cost: '', tax_amount: '', other_charges: '' };

describe('aperçu d’un achat', () => {
  it('connaît le contenu de chaque unité', () => {
    expect(unitFactor(product(), unit('ctn'))).toBe('40.000000');
    expect(unitFactor(product(), unit('pcs', { base_factor: '1' }))).toBe('1');
    expect(unitFactor(product(), unit('dz', { base_factor: '12.00000000' }))).toBe(
      '12.000000000000'
    );
    expect(unitFactor(product(), unit('box'))).toBeNull();
    expect(unitFactor(product(), undefined)).toBeNull();
  });

  it('calcule la ligne selon ce que vaut le prix saisi', () => {
    expect(linePreview(line(), '40')).toEqual({ base: '400.000000', total: '100.000000' });
    expect(linePreview(line({ unit_price: '0,25', price_basis: 'base' }), '40')?.total).toBe(
      '100.000000'
    );
    expect(linePreview(line({ unit_price: '100', price_basis: 'total' }), '40')?.total).toBe(
      '100.000000'
    );
  });

  it('déduit la remise une seule fois, en pourcentage ou en montant', () => {
    expect(linePreview(line({ discount: '12,5' }), '40')?.total).toBe('87.500000');
    expect(linePreview(line({ discount: '12,5', discount_type: 'amount' }), '40')?.total).toBe(
      '87.500000'
    );
    expect(linePreview(line({ discount: '101', discount_type: 'amount' }), '40')).toBeNull();
  });

  it('ne montre rien d’une ligne incomplète', () => {
    for (const missing of [{ quantity: '' }, { quantity: '0' }, { unit_price: 'abc' }])
      expect(linePreview(line(missing), '40')).toBeNull();
    expect(linePreview(line(), null)).toBeNull();
  });

  it('ajoute les frais, retire la remise globale et convertit au taux', () => {
    expect(
      purchasePreview(
        ['100.000000', '33.333333'],
        { ...NO_CHARGE, discount_amount: '3,333333', shipping_cost: '20' },
        '250.5'
      )
    ).toEqual({ subtotal: '133.333333', total: '150.000000', dzd: '37575.000000' });
    expect(purchasePreview(['10'], { ...NO_CHARGE, discount_amount: '11' }, null)).toBeNull();
    expect(purchasePreview(['10'], NO_CHARGE, null)?.dzd).toBeNull();
  });
});
