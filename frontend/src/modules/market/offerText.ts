import { useAmounts } from '../../shared/hooks/useAmounts';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { DeliveryRate, SoldBy } from '../../shared/types';

/** « −25 % » : arrondi vers le bas, une remise annoncée n'est jamais plus belle que la vraie. */
export function discountOf(price: string, regularPrice: string | null) {
  const percent = regularPrice ? Math.floor((1 - Number(price) / Number(regularPrice)) * 100) : 0;
  return percent > 0 ? `−${percent} %` : null;
}

/** Ce que contient l'unité vendue. Vide quand on achète simplement à la pièce. */
export function useSoldBy() {
  const { t } = useI18n();
  const { unit } = useReferenceNames();
  const { quantity } = useAmounts();
  return ({ unit_names, unit_quantity }: SoldBy) => {
    if (Number(unit_quantity) !== 1)
      return `${unit(unit_names.unit)} · ${quantity(unit_quantity)} ${unit_names.base.symbol}`;
    return unit_names.unit.symbol === 'pcs' && unit_names.unit.is_shared
      ? ''
      : t('market.perUnit', { unit: unit(unit_names.unit) });
  };
}

/** « 1 à 3 jours », « 2 jours », ou rien si la boutique n'a pas annoncé de délai. */
export function useDelay() {
  const { t } = useI18n();
  return ({ days_min: min, days_max: max }: Pick<DeliveryRate, 'days_min' | 'days_max'>) => {
    if (min !== null && max !== null && min !== max)
      return t('market.delayRange', { days: min, count: max });
    const days = max ?? min;
    return days === null ? '' : t('market.delay', { count: days });
  };
}
