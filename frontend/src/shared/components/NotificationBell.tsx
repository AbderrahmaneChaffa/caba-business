import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useUnreadCount } from '../hooks/useNotifications';
import { useI18n } from '../i18n/I18nProvider';

export function NotificationBell() {
  const { t } = useI18n();
  const { data: unread = 0 } = useUnreadCount();
  const label =
    unread > 0
      ? `${t('module.notifications')} : ${t('notice.unread', { count: unread })}`
      : t('module.notifications');

  return (
    <Link
      to="/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800"
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute end-0.5 top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-loss-700 px-1 text-[0.6875rem] font-semibold tabular-nums leading-none text-white"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
