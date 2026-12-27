import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TripStatus } from '../../shared/types';

const STYLES: Record<TripStatus, string> = {
  planned: 'badge-secondary',
  in_progress: 'badge-warning',
  completed: 'badge-success',
  cancelled: 'badge-destructive',
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const { t } = useI18n();
  return <span className={STYLES[status]}>{t(`trip.status.${status}`)}</span>;
}
