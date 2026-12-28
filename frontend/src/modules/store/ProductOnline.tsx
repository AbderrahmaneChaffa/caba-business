import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Money } from '../../shared/components/Money';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ListingBadge } from './StoreBadges';
import { useProductListing, useStore } from './useStore';

/** Vente en ligne d'un produit, depuis sa fiche. */
export function ProductOnline({ productId }: { productId: string }) {
  const { t } = useI18n();
  const { data: state } = useStore();
  const { data } = useProductListing(state?.store ? productId : undefined);
  if (!state?.is_included) return null;
  const listing = data?.data;

  return (
    <DetailSection
      id="product-online"
      title={t('listing.online')}
      actions={
        <Button asChild variant="outline">
          <Link
            to={
              !state.store
                ? '/store'
                : listing
                  ? `/store/listings/${listing.id}`
                  : `/store/listings/new?product=${productId}`
            }
          >
            {t(!state.store ? 'store.create' : listing ? 'common.edit' : 'listing.publishProduct')}
          </Link>
        </Button>
      }
    >
      {listing ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <ListingBadge status={listing.status} />
          <span className="break-words">{listing.title}</span>
          <span className="font-medium">
            <Money value={listing.price} />
          </span>
        </p>
      ) : (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t(state.store ? 'listing.notOnline' : 'store.emptyHint')}
        </p>
      )}
    </DetailSection>
  );
}
