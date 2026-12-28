import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ListingStatus, StoreStatus } from '../../shared/types';

const STORE = {
  draft: 'badge-secondary',
  pending: 'badge-warning',
  active: 'badge-success',
  closed: 'badge-secondary',
  suspended: 'badge-destructive',
} satisfies Record<StoreStatus, string>;

const LISTING = {
  draft: 'badge-secondary',
  pending: 'badge-warning',
  published: 'badge-success',
  paused: 'badge-secondary',
  rejected: 'badge-destructive',
  removed: 'badge-destructive',
} satisfies Record<ListingStatus, string>;

export function StoreBadge({ status }: { status: StoreStatus }) {
  const { t } = useI18n();
  return <span className={STORE[status]}>{t(`store.status.${status}`)}</span>;
}

export function ListingBadge({ status }: { status: ListingStatus }) {
  const { t } = useI18n();
  return <span className={LISTING[status]}>{t(`listing.status.${status}`)}</span>;
}
