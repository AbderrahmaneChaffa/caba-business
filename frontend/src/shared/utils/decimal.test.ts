import { describe, expect, it } from 'vitest';
import {
  add,
  divide,
  isNegative,
  multiply,
  parseDecimal,
  round,
  subtract,
  trimDecimal,
} from './decimal';

describe('parseDecimal', () => {
  it.each([
    ['1250,50', '1250.50'],
    ['1 250,5', '1250.5'],
    ['1\u202f250.5', '1250.5'],
    ['0.25', '0.25'],
    ['٢٥٠٫٥', '250.5'],
    // Plus de chiffres qu'un nombre JavaScript ne peut en garder
    ['123456789012.123456', '123456789012.123456'],
  ])('« %s » devient %s', (input, expected) => expect(parseDecimal(input)).toBe(expected));

  it.each(['', 'abc', '-5', '1e3', '1,234.50', '1.234,50', '5,', ',5', '1,2,3'])(
    '« %s » est refusé plutôt que deviné',
    (input) => expect(parseDecimal(input)).toBeNull()
  );
});

it('trimDecimal retire les zéros inutiles, et eux seuls', () => {
  expect(['40.000000', '0.250000', '100', '1000.000000', '0.000000'].map(trimDecimal)).toEqual([
    '40',
    '0.25',
    '100',
    '1000',
    '0',
  ]);
  expect(trimDecimal(null)).toBe('');
});

describe('calculs exacts', () => {
  it('ne perd rien là où un nombre flottant se trompe', () => {
    expect(add('0.1', '0.2')).toBe('0.3');
    expect(add()).toBe('0');
    expect(subtract('100', '99.999999')).toBe('0.000001');
    expect(subtract('5', '7.5')).toBe('-2.5');
    expect(multiply('987654321.123456', '34.12345678')).toBe('33702179540.43649186023168');
  });

  it('arrondit au pair, comme l’API', () => {
    expect(round('2.5', 0)).toBe('2');
    expect(round('3.5', 0)).toBe('4');
    expect(round('0.0000005', 6)).toBe('0.000000');
    expect(round('0.0000015', 6)).toBe('0.000002');
    expect(round('-2.5000001', 0)).toBe('-3');
    expect(round('40', 2)).toBe('40.00');
  });

  it('divise sans passer par un nombre flottant', () => {
    expect(divide('25000', '100', 8)).toBe('250.00000000');
    expect(divide('77000', '300', 8)).toBe('256.66666667');
    expect(divide('1', '3', 6)).toBe('0.333333');
    expect(divide('-1', '0.8', 2)).toBe('-1.25');
  });

  it('reconnaît un montant négatif', () => {
    expect([isNegative('-0.000000'), isNegative('-0.01'), isNegative('3')]).toEqual([
      false,
      true,
      false,
    ]);
  });
});
