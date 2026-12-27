import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { isNegative } from '../../shared/utils/decimal';

/**
 * Montant qui peut être une perte : le signe et la couleur le disent. Un coût ordinaire porte le signe
 * sans la couleur (« ordinary »), sinon tout le tableau aurait l'air d'une mauvaise nouvelle.
 */
export function Money({ value, ordinary = false }: { value: string; ordinary?: boolean }) {
  const { amount } = useAmounts();
  const { isRTL } = useI18n();
  return (
    // Le signe d'un montant négatif suffirait à le faire lire de gauche à droite en arabe
    <bdi
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`whitespace-nowrap tabular-nums ${isNegative(value) && !ordinary ? 'text-loss-700 dark:text-loss-400' : ''}`}
    >
      {amount(value)}
    </bdi>
  );
}
