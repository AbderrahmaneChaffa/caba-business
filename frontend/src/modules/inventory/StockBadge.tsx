import { useI18n } from '../../shared/i18n/I18nProvider';
import type { StockLevel } from '../../shared/types';

const TONE = { ok: 'badge-success', low: 'badge-warning', out: 'badge-destructive' };

export function StockBadge({ state }: { state: StockLevel['state'] }) {
  const { t } = useI18n();
  return <span className={TONE[state]}>{t(`stock.level.${state}`)}</span>;
}
