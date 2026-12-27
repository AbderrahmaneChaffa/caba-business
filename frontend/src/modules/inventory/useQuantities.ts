import { useMemo } from 'react';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product, Unit } from '../../shared/types';
import { isZero, multiply, subtract } from '../../shared/utils/decimal';

type Packaged = { base_unit: Unit; packagings: Product['packagings'] };

/** Quantités de stock, toujours tenues dans l'unité de base du produit. */
export function useQuantities() {
  const { t, formatNumber, isRTL } = useI18n();
  const { quantity } = useAmounts();
  return useMemo(() => {
    // En arabe, « 3 pcs » au milieu d'une phrase s'isole : sans cela le nombre change de côté
    const isolate = (text: string) => (isRTL ? `\u2068${text}\u2069` : text);
    const of = (value: string, unit: Pick<Unit, 'symbol'>) =>
      isolate(`${quantity(value)} ${unit.symbol}`);
    return {
      of,
      /** « +12 pcs », « −3 pcs » : ce qu'un mouvement a changé. */
      change: (value: string, unit: Pick<Unit, 'symbol'>) =>
        `${formatNumber(Number(value), { maximumFractionDigits: 6, signDisplay: 'exceptZero' })} ${unit.symbol}`,
      /** « 6 ctn et 37 pcs », avec le plus grand contenant qui tienne. Null si aucun ne tient. */
      packs: (value: string, { base_unit, packagings }: Packaged) => {
        const [largest] = packagings
          .filter(
            ({ quantity: content }) => Number(content) > 1 && Number(content) <= Number(value)
          )
          .sort((a, b) => Number(b.quantity) - Number(a.quantity));
        if (!largest) return null;
        const count = String(Math.floor(Number(value) / Number(largest.quantity)));
        const rest = subtract(value, multiply(largest.quantity, count));
        const packs = of(count, largest.unit);
        return isZero(rest)
          ? packs
          : t('stock.packs', { amount: packs, spent: of(rest, base_unit) });
      },
    };
  }, [t, formatNumber, isRTL, quantity]);
}
