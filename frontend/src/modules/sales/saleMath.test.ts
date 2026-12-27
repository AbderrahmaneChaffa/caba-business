import { describe, expect, it } from 'vitest';
import { costOf, marginOf } from './saleMath';

const LOTS = [
  { quantity: '100.000000', unit_cost_dzd: '62.500000' },
  { quantity: '40.000000', unit_cost_dzd: '72.500000' },
];

describe('coût des pièces qui sortiraient', () => {
  it('prend les plus anciennes d’abord et passe d’un arrivage à l’autre', () => {
    expect(Number(costOf(LOTS, '0', '100'))).toBe(6250);
    expect(Number(costOf(LOTS, '0', '120'))).toBe(6250 + 20 * 72.5);
  });

  it('commence après les pièces que prennent les lignes précédentes', () => {
    expect(Number(costOf(LOTS, '90', '20'))).toBe(10 * 62.5 + 10 * 72.5);
    expect(Number(costOf(LOTS, '100', '40'))).toBe(2900);
  });

  it('ne donne aucun coût quand il manque des pièces', () => {
    expect(costOf(LOTS, '0', '141')).toBeNull();
    expect(costOf(LOTS, '130', '20')).toBeNull();
    expect(costOf([], '0', '1')).toBeNull();
  });
});

describe('bénéfice', () => {
  it('distingue la part du prix de vente et celle du coût', () => {
    expect(marginOf('1000', '750')).toEqual({
      gross_profit: '250',
      margin_percentage: '25.00',
      markup_percentage: '33.33',
    });
  });

  it('accepte une perte, une vente offerte et un coût nul', () => {
    expect(marginOf('700', '750').gross_profit).toBe('-50');
    expect(marginOf('0', '750').margin_percentage).toBeNull();
    expect(marginOf('500', '0')).toMatchObject({
      margin_percentage: '100.00',
      markup_percentage: null,
    });
  });
});
