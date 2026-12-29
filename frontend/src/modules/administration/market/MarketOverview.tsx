import { Link } from 'react-router-dom';
import { adminMarketApi } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { DetailSection } from '../../../shared/components/Details';
import { QueryView } from '../../../shared/components/QueryView';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminMarketOverview } from '../../../shared/types';
import { useMarketItem } from '../adminQueries';
import { Tile } from '../Tile';
import { WeeklyBars } from '../WeeklyBars';

const tab = (query: string) => `/admin/market?tab=${query}`;

export function MarketOverview() {
  const query = useMarketItem(['overview'], adminMarketApi.overview);
  return <QueryView query={query}>{(overview) => <Figures overview={overview} />}</QueryView>;
}

function Figures({ overview }: { overview: AdminMarketOverview }) {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  const names = useMarketNames();
  const { stores, listings, orders, weeks } = overview;

  return (
    <div className="space-y-6">
      <Waiting waiting={overview.waiting} />
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          label={t('adminMarket.openStores')}
          to={tab('stores&status=active')}
          note={t('adminMarket.suspendedNote', { count: stores.suspended })}
        >
          {formatNumber(stores.open)}
        </Tile>
        <Tile
          label={t('adminMarket.liveListings')}
          to={tab('listings&status=published')}
          note={t('adminMarket.removedNote', { count: listings.removed })}
        >
          {formatNumber(listings.live)}
        </Tile>
        <Tile
          label={t('adminMarket.placed', { count: orders.days })}
          to={tab('orders')}
          note={t('adminMarket.placedNote', { count: orders.delivered })}
        >
          {formatNumber(orders.placed)}
        </Tile>
        <Tile
          label={t('adminMarket.amount', { count: orders.days })}
          to={tab('orders')}
          note={t('adminMarket.amountNote', { count: orders.lost })}
        >
          <bdi>{amount(orders.amount)}</bdi>
        </Tile>
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <WeeklyBars
          title={t('adminMarket.perWeek')}
          max={Math.max(1, ...weeks.map(({ count }) => count))}
          weeks={weeks}
        />
        {orders.wilayas.length > 0 && (
          <DetailSection
            id="market-wilayas"
            title={t('adminMarket.topWilayas', { count: orders.days })}
          >
            <table className="w-full text-sm">
              <tbody>
                {orders.wilayas.map(({ wilaya, count }) => (
                  <tr
                    key={wilaya}
                    className="border-t border-neutral-200 first:border-0 dark:border-neutral-800"
                  >
                    <th scope="row" className="py-2 text-start font-normal">
                      <Link to={tab(`orders&wilaya=${wilaya}`)} className="rounded hover:underline">
                        {names.wilaya(wilaya) || (names.source.isPending ? '…' : wilaya)}
                      </Link>
                    </th>
                    <td className="py-2 text-end tabular-nums">{formatNumber(count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DetailSection>
        )}
      </div>
    </div>
  );
}

const WAITING = {
  stores: 'stores&status=pending',
  listings: 'listings&status=pending',
  claims: 'cases&kind=claim&status=open',
  reports: 'cases&kind=report&status=open',
} as const;

function Waiting({ waiting }: Pick<AdminMarketOverview, 'waiting'>) {
  const { t } = useI18n();
  const shown = (Object.keys(WAITING) as (keyof typeof WAITING)[]).filter((key) => waiting[key]);
  if (shown.length === 0) return <Alert tone="success">{t('adminMarket.nothingWaiting')}</Alert>;
  return (
    <Alert tone="warning">
      <p className="font-semibold">{t('adminMarket.waiting')}</p>
      <ul>
        {shown.map((key) => (
          <li key={key}>
            <Link to={tab(WAITING[key])} className="inline-block py-1 underline underline-offset-2">
              {t(`adminMarket.waiting.${key}`, { count: waiting[key] })}
            </Link>
          </li>
        ))}
      </ul>
    </Alert>
  );
}
