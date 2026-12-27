import { describe, expect, it } from 'vitest';
import { parseDecimal, trimDecimal } from './decimal';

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
