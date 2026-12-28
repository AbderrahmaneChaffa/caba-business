import { X } from 'lucide-react';
import { adminMarketApi } from '../../../services/api';
import { Button } from '../../../shared/components/Button';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { useMarketItem } from '../adminQueries';

/** Liste ouverte depuis la fiche d'une boutique : rappelle laquelle, et permet d'en sortir. */
export function StoreFilter({ id, onClear }: { id: string; onClear: () => void }) {
  const { t } = useI18n();
  const { data } = useMarketItem(['store', id], () => adminMarketApi.store(id));
  const label = t('adminMarket.oneStore', { name: data?.name ?? '…' });
  return (
    <Button
      variant="secondary"
      aria-label={t('report.removeFilter', { label })}
      onClick={onClear}
      className="max-w-full"
    >
      <bdi className="truncate">{label}</bdi>
      <X className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Button>
  );
}
