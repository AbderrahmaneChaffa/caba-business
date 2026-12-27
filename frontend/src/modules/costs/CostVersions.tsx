import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useCostVersions } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { LandedCostLine } from '../../shared/types';

/** Ce que le coût d'un produit a valu dans le temps, de la version en vigueur à la première. */
export function CostVersions({ line, onClose }: { line: LandedCostLine; onClose: () => void }) {
  const { t, formatDate } = useI18n();
  const names = useReferenceNames();
  const { amount, unitAmount } = useAmounts();
  const query = useCostVersions(line.purchase.id, line.purchase_item_id);

  return (
    <Modal title={t('landed.historyOf', { name: names.product(line.product) })} onClose={onClose}>
      <p className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">
        {t('landed.historyHint')}
      </p>
      <QueryView query={query}>
        {(versions) => (
          <ol className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {versions.map((version) => (
              <li key={version.version} className="flex items-start justify-between gap-4 py-3">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {formatDate(version.calculated_at, { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                    {t('landed.versionParts', {
                      amount: amount(version.product_cost_dzd),
                      spent: amount(version.expenses_dzd),
                    })}
                  </span>
                  {version.calculated_by && (
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      {t('landed.by', { name: version.calculated_by })}
                    </span>
                  )}
                </span>
                <span className="text-end">
                  <bdi className="block whitespace-nowrap font-medium tabular-nums">
                    {unitAmount(version.unit_cost_dzd)} / {line.base_unit}
                  </bdi>
                  {version.is_current && (
                    <span className="badge-success">{t('landed.current')}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </QueryView>
    </Modal>
  );
}
