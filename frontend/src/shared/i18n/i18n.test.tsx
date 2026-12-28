import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { LOCALES, type Locale } from './catalog';
import { I18nProvider, useI18n } from './I18nProvider';
import { ar } from './messages/ar';
import { en } from './messages/en';
import { fr, type MessageId } from './messages/fr';

function useLocale(locale: Locale) {
  localStorage.setItem('locale', locale);
  return renderHook(useI18n, { wrapper: I18nProvider }).result.current;
}

const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{(\w+)[,}]/g)].map(([, name]) => name))].sort();

describe('traductions', () => {
  it('emploie les mêmes variables dans les trois langues', () => {
    for (const id of Object.keys(fr) as MessageId[]) {
      expect(placeholders(en[id]), id).toEqual(placeholders(fr[id]));
      expect(placeholders(ar[id]), id).toEqual(placeholders(fr[id]));
    }
  });

  it.each(LOCALES.map(({ code }) => code))('interprète tous les textes : %s', (code) => {
    const { t } = useLocale(code);
    const values = {
      seconds: 3,
      count: 1000,
      days: 3,
      email: 'a@b.dz',
      name: 'A',
      workspace: 'B',
      plan: 'C',
      label: 'D',
      year: '2026',
      page: 1,
      amount: '1',
      spent: '1',
      budget: '2',
      pages: 3,
      total: 60,
      number: 1,
      decimals: 6,
      unit: 'pcs',
      currency: 'EUR',
      rate: '250',
      official: '240',
      gap: '4',
      type: 'E',
      date: 'F',
      code: 'G',
    };
    for (const id of Object.keys(fr) as MessageId[]) {
      const text = t(id, values);
      expect(text, id).not.toBe(id);
      expect(text, id).not.toMatch(/[{}]/);
    }
  });

  it('sépare en arabe un code et un montant voisins, et laisse les autres langues intactes', () => {
    const values = { name: 'Amina', code: 'EXP-0002', amount: '100' };
    expect(useLocale('ar').t('notice.expense_submitted', values)).toContain(
      '\u2068EXP-0002\u2069، \u2068100\u2069'
    );
    expect(useLocale('fr').t('notice.expense_submitted', values)).not.toMatch(/[\u2068\u2069]/);
  });

  it('écrit les dates sur 24 heures', () => {
    const { formatDate } = useLocale('fr');
    const text = formatDate('2026-12-27T14:05:00', { dateStyle: 'medium', timeStyle: 'short' });
    expect(text).toContain('14:05');
    expect(text).not.toMatch(/PM/i);
  });

  it('écrit les nombres de la même façon dans un texte et dans un montant', () => {
    const { t, formatMoney } = useLocale('ar');
    const inText = t('pricing.products', { count: 5000 }).split(' ')[0];
    expect(formatMoney(5000)).toContain(inText);
  });
});
