import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { Alert } from '../../../shared/components/Alert';
import { Button } from '../../../shared/components/Button';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTabs } from '../../../shared/components/SectionTabs';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { useAdminSettings } from '../adminQueries';
import { Cases } from './Cases';
import { Categories } from './Categories';
import { Listings } from './Listings';
import { MarketOverview } from './MarketOverview';
import { MarketSettings } from './MarketSettings';
import { Orders } from './Orders';
import { Stores } from './Stores';

/** Administration de Caba Market. Les données internes des boutiques n'y paraissent jamais. */
export function AdminMarket() {
  const { t } = useI18n();
  const settings = useAdminSettings();
  usePageTitle('adminMarket.title');
  const sections = [
    { id: 'overview', content: <MarketOverview /> },
    { id: 'stores', content: <Stores /> },
    { id: 'listings', content: <Listings /> },
    { id: 'orders', content: <Orders /> },
    { id: 'cases', content: <Cases /> },
    { id: 'categories', content: <Categories /> },
    { id: 'settings', content: <MarketSettings query={settings} /> },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('adminMarket.title')}
        subtitle={t('adminMarket.text')}
        actions={
          <Button asChild variant="outline">
            <a href="/market" target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {t('adminMarket.visit')}
            </a>
          </Button>
        }
      />
      {settings.data?.market_open === false && (
        <Alert
          tone="info"
          action={
            <Link
              to="/admin/market?tab=settings"
              className="rounded py-1 font-medium underline underline-offset-2"
            >
              {t('adminMarket.goSettings')}
            </Link>
          }
        >
          {t('adminMarket.closed')}
        </Alert>
      )}
      <SectionTabs
        label={t('adminMarket.title')}
        sections={sections.map(({ id, content }) => ({
          id,
          label: t(`adminMarket.tab.${id}`),
          visible: true,
          content,
        }))}
      />
    </div>
  );
}
