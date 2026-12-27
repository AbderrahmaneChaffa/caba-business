import { useMemo } from 'react';
import { useI18n } from '../i18n/I18nProvider';

/** Un montant rond s'écrit sans centimes, les autres avec leurs deux chiffres. */
const CENTS: Intl.NumberFormatOptions = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: 'stripIfInteger',
};

/** Affichage des montants, taux et dates reçus de l'API. L'arrondi n'est que visuel. */
export function useAmounts() {
  const { t, formatNumber, formatDate } = useI18n();
  return useMemo(() => {
    const amount = (value: string, currency = 'DZD') =>
      `${formatNumber(Number(value), CENTS)} ${currency === 'DZD' ? t('common.dzd') : currency}`;
    return {
      amount,
      /** Coût d'une pièce : quelques centimes de devise, d'où quatre décimales. */
      unitAmount: (value: string, currency = 'DZD') =>
        `${formatNumber(Number(value), { maximumFractionDigits: 4 })} ${currency === 'DZD' ? t('common.dzd') : currency}`,
      rate: (value: string) => formatNumber(Number(value), { maximumFractionDigits: 4 }),
      quantity: (value: string) => formatNumber(Number(value), { maximumFractionDigits: 6 }),
      /** « +1 000 DA (+4,17 %) » */
      gap: (cost: { amount: string; percent: string }) =>
        `${formatNumber(Number(cost.amount), { maximumFractionDigits: 2, signDisplay: 'exceptZero' })} ${t('common.dzd')} (${formatNumber(Number(cost.percent), { maximumFractionDigits: 2, signDisplay: 'exceptZero' })} %)`,
      day: (date: string) => formatDate(date, { dateStyle: 'medium', timeZone: 'UTC' }),
    };
  }, [t, formatNumber, formatDate]);
}
