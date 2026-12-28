import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminUser } from '../../shared/types';

export function UserBadges({ user }: { user: AdminUser }) {
  const { t } = useI18n();
  return (
    <span className="flex flex-wrap gap-1.5">
      {user.is_super_admin && <span className="badge-primary">{t('admin.userStatus.admin')}</span>}
      {user.account === 'customer' && (
        <span className="badge-secondary">{t('adminMarket.buyerBadge')}</span>
      )}
      <span className={user.is_active ? 'badge-success' : 'badge-destructive'}>
        {t(user.is_active ? 'admin.userStatus.active' : 'admin.userStatus.suspended')}
      </span>
      {!user.email_verified_at && (
        <span className="badge-warning">{t('admin.userStatus.unverified')}</span>
      )}
    </span>
  );
}
