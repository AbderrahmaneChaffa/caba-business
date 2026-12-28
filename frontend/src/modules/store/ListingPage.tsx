import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { listingsApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useMarketInfo } from '../../shared/hooks/useMarketInfo';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ListingDetails } from '../../shared/types';
import { ListingForm } from './ListingForm';
import { ListingBadge } from './StoreBadges';
import { useCandidates, useListing, useListingActions, useProductListing } from './useStore';

const BACK = '/store?tab=listings';

/** Nouvelle annonce : le produit d'abord, repris du catalogue. */
export function NewListing() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const productId = params.get('product') ?? undefined;
  const query = useProductListing(productId);
  usePageTitle('listing.new');

  if (!productId) return <Candidates />;
  return (
    <QueryView query={query}>
      {({ data, product }) =>
        data ? (
          <Opened listing={data}>
            <ListingForm key={data.id} listing={data} product={product} />
          </Opened>
        ) : (
          <div className="max-w-3xl space-y-6">
            <PageHeader
              title={t('listing.new')}
              subtitle={`${product.name} · ${product.code}`}
              back={{ to: '/store/listings/new', label: t('listing.otherProduct') }}
            />
            <ListingForm product={product} />
          </div>
        )
      }
    </QueryView>
  );
}

export function ListingPage() {
  const { id } = useParams();
  const query = useListing(id);
  usePageTitle('module.store');
  return (
    <QueryView query={query}>
      {({ data, product }) => (
        <Opened listing={data}>
          <ListingForm key={data.id} listing={data} product={product} />
        </Opened>
      )}
    </QueryView>
  );
}

function Candidates() {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const query = useCandidates(search);
  const onSearch = useCallback((value: string) => setSearch(value), []);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={t('listing.new')}
        subtitle={t('listing.chooseProduct')}
        back={{ to: BACK, label: t('module.store') }}
      />
      <div className="flex">
        <SearchField label={t('product.search')} value={search} onSearch={onSearch} />
      </div>
      <QueryView query={query}>
        {(products) =>
          products.length === 0 ? (
            <EmptyState title={t('common.noResult')}>{t('listing.noCandidate')}</EmptyState>
          ) : (
            <ul className="card divide-y divide-neutral-200 dark:divide-neutral-800">
              {products.map(({ id, name, code }) => (
                <li key={id}>
                  <Link
                    to={`/store/listings/new?product=${id}`}
                    className="flex min-h-12 items-center justify-between gap-4 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-900"
                  >
                    <span className="min-w-0 break-words font-medium">{name}</span>
                    <bdi className="shrink-0 text-sm text-neutral-600 dark:text-neutral-400">
                      {code}
                    </bdi>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </div>
  );
}

/** En-tête d'une annonce existante : état, actions, et ce qui la cache aux visiteurs. */
function Opened({ listing, children }: { listing: ListingDetails; children: React.ReactNode }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const act = useListingActions();
  const errorMessage = useErrorMessage();
  const { data: market } = useMarketInfo();
  const [busy, setBusy] = useState(false);
  const isRemoved = listing.status === 'removed';
  const isOnline = listing.status === 'published' || listing.status === 'pending';

  const change = async (action: 'publish' | 'pause') => {
    setBusy(true);
    try {
      const { data } = await act((id) => listingsApi.setStatus(id, listing.id, action));
      toast.success(
        t(
          action === 'pause'
            ? 'listing.done.paused'
            : data.status === 'pending'
              ? 'listing.done.pending'
              : 'listing.done.published'
        )
      );
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
    setBusy(false);
  };
  const remove = async () => {
    try {
      await act((id) => listingsApi.remove(id, listing.id));
      toast.success(t('common.deleted'));
      void navigate(BACK, { replace: true });
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={listing.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <ListingBadge status={listing.status} />
            <Link to={`/products/${listing.product.id}`} className="text-sm underline">
              {listing.product.name} · <bdi>{listing.product.code}</bdi>
            </Link>
          </span>
        }
        back={{ to: BACK, label: t('module.store') }}
        actions={
          !isRemoved && (
            <>
              {listing.is_live && listing.store.is_open && market?.is_open && (
                <Button asChild variant="outline">
                  <Link to={`/market/p/${listing.slug}`}>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    {t('listing.see')}
                  </Link>
                </Button>
              )}
              {isOnline ? (
                <Button variant="outline" loading={busy} onClick={() => void change('pause')}>
                  {t('listing.pause')}
                </Button>
              ) : (
                <Button
                  loading={busy}
                  disabled={listing.missing.length > 0}
                  onClick={() => void change('publish')}
                >
                  {t('listing.publish')}
                </Button>
              )}
              <DeleteButton
                name={listing.title}
                consequence={t('listing.deleteHint')}
                onDelete={remove}
              />
            </>
          )
        }
      />
      <div className="space-y-3 empty:hidden">
        {listing.status_reason && (
          <Alert tone={isRemoved ? 'error' : 'warning'}>
            {t(isRemoved ? 'listing.removedNotice' : 'listing.rejectedNotice', {
              label: listing.status_reason,
            })}
          </Alert>
        )}
        {!isRemoved && listing.missing.length > 0 && (
          <Alert tone="info">
            <p>{t('listing.missing')}</p>
            <ul className="mt-1 list-disc ps-5">
              {listing.missing.map((gap) => (
                <li key={gap}>{t(`listing.gap.${gap}`)}</li>
              ))}
            </ul>
          </Alert>
        )}
        {listing.status === 'published' && !listing.store.is_open && (
          <Alert tone="info">{t('listing.storeHidden')}</Alert>
        )}
        {listing.status === 'published' && listing.available === 0 && (
          <Alert tone="warning">{t('listing.outNotice')}</Alert>
        )}
      </div>
      {children}
    </div>
  );
}
