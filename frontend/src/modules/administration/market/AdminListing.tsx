import { Link, useParams } from 'react-router-dom';
import { adminMarketApi } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { DetailSection, Details } from '../../../shared/components/Details';
import { PageHeader } from '../../../shared/components/PageHeader';
import { QueryView } from '../../../shared/components/QueryView';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminListingAction, AdminListingDetails, ListingStatus } from '../../../shared/types';
import { useSoldBy } from '../../market/offerText';
import { ListingBadge } from '../../store/StoreBadges';
import { useMarketItem, useMarketWrite } from '../adminQueries';
import { Decisions, type Decision } from './Decisions';
import { History } from './History';

const CHOICES: Record<AdminListingAction, Decision<ListingStatus>> = {
  approve: {
    from: ['pending'],
    label: 'adminMarket.approve',
    title: 'adminMarket.approveListingQuestion',
    hint: 'adminMarket.approveListingHint',
    kind: 'grants',
  },
  reject: {
    from: ['pending'],
    label: 'adminMarket.reject',
    title: 'adminMarket.rejectTitle',
    hint: 'adminMarket.rejectHint',
    kind: 'takes',
  },
  remove: {
    from: ['pending', 'published', 'paused'],
    label: 'adminMarket.remove',
    title: 'adminMarket.removeTitle',
    hint: 'adminMarket.removeHint',
    kind: 'takes',
  },
  restore: {
    from: ['removed'],
    label: 'adminMarket.restore',
    title: 'adminMarket.restoreListingTitle',
    hint: 'adminMarket.restoreListingHint',
    kind: 'returns',
  },
};

export function AdminListing() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('adminMarket.listing');
  const query = useMarketItem(['listing', id], () => adminMarketApi.listing(id));
  const save = useMarketWrite();

  return (
    <QueryView query={query}>
      {(listing) => (
        <div className="space-y-6">
          <PageHeader
            back={{ to: '/admin/market?tab=listings', label: t('adminMarket.tab.listings') }}
            title={listing.title}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                <ListingBadge status={listing.status} />
                <Link to={`/admin/market/stores/${listing.store.id}`} className="underline">
                  <bdi>{listing.store.name}</bdi>
                </Link>
              </span>
            }
            actions={
              <Decisions
                name={listing.title}
                status={listing.status}
                choices={CHOICES}
                onDecide={(action, reason) =>
                  save(['listing', id], adminMarketApi.decideListing(id, action, reason))
                }
              />
            }
          />
          {listing.status_reason && (
            <Alert tone="warning">
              {t('common.reason')} : <bdi>{listing.status_reason}</bdi>
            </Alert>
          )}
          <PublicSide listing={listing} />
          <History cases={listing.cases} logs={listing.logs} />
        </div>
      )}
    </QueryView>
  );
}

function PublicSide({ listing }: { listing: AdminListingDetails }) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const { category } = useMarketNames();
  const soldBy = useSoldBy()(listing);
  const price = ({ price, regular_price }: { price: string; regular_price: string | null }) => (
    <span className="tabular-nums">
      {amount(price)}
      {regular_price && (
        <s className="ms-2 text-neutral-500 dark:text-neutral-400">{amount(regular_price)}</s>
      )}
    </span>
  );

  return (
    <DetailSection
      id="listing-public"
      title={t('adminMarket.publicInfo')}
      actions={
        listing.is_visible && (
          <a
            href={`/market/p/${listing.slug}`}
            target="_blank"
            rel="noreferrer"
            className="rounded py-1 text-sm underline underline-offset-2"
          >
            {t('adminMarket.seePublic')}
          </a>
        )
      }
    >
      {listing.images.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {listing.images.map((image, index) => (
            <li key={image.url}>
              <a href={image.url} target="_blank" rel="noreferrer">
                <img
                  src={image.thumbnail}
                  alt={t('photo.name', { number: index + 1 })}
                  className="h-28 w-28 rounded-lg bg-neutral-100 object-cover dark:bg-neutral-800"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      <Details
        items={[
          {
            label: t('adminMarket.price'),
            value: (
              <>
                {price(listing)}
                {soldBy && <span className="block text-sm">{soldBy}</span>}
              </>
            ),
          },
          { label: t('market.category'), value: listing.category && category(listing.category) },
          ...(listing.variants.length > 0
            ? [
                {
                  label: t('listing.variants'),
                  value: (
                    <span className="block space-y-1">
                      {listing.variants.map((variant) => (
                        <span key={variant.id} className="block">
                          <bdi>{variant.name}</bdi> · {price(variant)}
                        </span>
                      ))}
                    </span>
                  ),
                },
              ]
            : []),
          {
            label: t('adminMarket.publishedOn'),
            value:
              listing.published_at && formatDate(listing.published_at, { dateStyle: 'medium' }),
          },
          { label: t('market.description'), value: listing.description, wide: true },
          ...(listing.details ?? []).map(({ label, value }) => ({ label, value })),
        ]}
      />
    </DetailSection>
  );
}
