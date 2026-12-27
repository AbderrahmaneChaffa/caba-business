import { useI18n } from '../i18n/I18nProvider';
import type { SupportAccess } from '../types';

const BADGES: Record<SupportAccess['status'], string> = {
  pending: 'badge-warning',
  approved: 'badge-success',
  refused: 'badge-secondary',
  closed: 'badge-secondary',
};

export function SupportStatus({ status }: { status: SupportAccess['status'] }) {
  const { t } = useI18n();
  return <span className={BADGES[status]}>{t(`support.status.${status}`)}</span>;
}
