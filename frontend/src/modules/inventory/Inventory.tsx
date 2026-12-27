import { PageHeader } from '../../shared/components/PageHeader';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Movements } from './Movements';
import { StockButtons } from './StockButtons';
import { StockLevels } from './StockLevels';
import { Transfers } from './Transfers';
import { Valuation } from './Valuation';
import { Warehouses } from './Warehouses';

export function Inventory() {
  const { t } = useI18n();
  const can = usePermissions();
  usePageTitle('module.inventory');

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('module.inventory')}
        subtitle={t('stock.subtitle')}
        actions={can('manage_stock_movements') && <StockButtons />}
      />
      <SectionTabs
        label={t('module.inventory')}
        sections={[
          { id: 'levels', label: t('stock.tab.levels'), visible: true, content: <StockLevels /> },
          {
            id: 'movements',
            label: t('stock.tab.movements'),
            visible: true,
            content: <Movements />,
          },
          {
            id: 'transfers',
            label: t('stock.tab.transfers'),
            visible: true,
            content: <Transfers />,
          },
          {
            id: 'warehouses',
            label: t('stock.tab.warehouses'),
            visible: true,
            content: <Warehouses />,
          },
          {
            id: 'valuation',
            label: t('stock.tab.valuation'),
            visible: can('manage_landed_costs'),
            content: <Valuation />,
          },
        ]}
      />
    </div>
  );
}
