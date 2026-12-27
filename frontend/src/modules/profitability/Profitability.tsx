import { PageHeader } from '../../shared/components/PageHeader';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PriceList } from './PriceList';
import { ProductProfits } from './ProductProfits';
import { ProfitOverview } from './ProfitOverview';
import { TripProfits } from './TripProfits';

export function Profitability() {
  const { t } = useI18n();
  const seesProfit = usePermissions()('manage_profitability');
  usePageTitle('module.profitability');

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.profitability')} subtitle={t('profitability.subtitle')} />
      <SectionTabs
        label={t('module.profitability')}
        sections={[
          {
            id: 'overview',
            label: t('profitability.tab.overview'),
            visible: seesProfit,
            content: <ProfitOverview />,
          },
          {
            id: 'trips',
            label: t('profitability.tab.trips'),
            visible: seesProfit,
            content: <TripProfits />,
          },
          {
            id: 'products',
            label: t('profitability.tab.products'),
            visible: seesProfit,
            content: <ProductProfits />,
          },
          {
            id: 'prices',
            label: t('profitability.tab.prices'),
            visible: true,
            content: <PriceList />,
          },
        ]}
      />
    </div>
  );
}
