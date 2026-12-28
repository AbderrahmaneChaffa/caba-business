import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  Boxes,
  CreditCard,
  LifeBuoy,
  MessageSquareWarning,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useListParams } from '../../shared/hooks/useListParams';
import { useNotices, useReadNotice } from '../../shared/hooks/useNotifications';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { NoticeEvent } from '../../shared/types';
import { useNoticeText } from './useNoticeText';

const ICONS: Record<NoticeEvent, LucideIcon> = {
  expense_submitted: Receipt,
  expense_decided: Receipt,
  late_customers: Wallet,
  late_purchases: ShoppingBag,
  low_stock: Boxes,
  member_joined: UserPlus,
  support_requested: LifeBuoy,
  subscription: CreditCard,
  store_status: Store,
  listing_status: Tag,
  market_order_received: ShoppingCart,
  market_order_cancelled: ShoppingCart,
  market_claim: MessageSquareWarning,
};

export function NoticeList() {
  const { t, formatDate } = useI18n();
  const describe = useNoticeText();
  const read = useReadNotice();
  const { get, set, page } = useListParams();
  const unreadOnly = get('unread') === '1';
  const query = useNotices({ page, unread: unreadOnly ? 1 : undefined });

  return (
    <div className="space-y-4">
      <CheckboxField
        label={t('notice.unreadOnly')}
        checked={unreadOnly}
        onChange={(event) => set({ unread: event.target.checked ? 1 : undefined })}
      />
      <QueryView query={query}>
        {({ data: notices, meta, unread }) =>
          notices.length === 0 ? (
            <EmptyState title={t(unreadOnly ? 'notice.allRead' : 'notice.empty')}>
              {t('notice.emptyHint')}
            </EmptyState>
          ) : (
            <>
              {unread > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {t('notice.unread', { count: unread })}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => void read()}>
                    {t('notice.readAll')}
                  </Button>
                </div>
              )}
              <ul
                aria-label={t('notice.list')}
                className="card divide-y divide-neutral-200 overflow-hidden dark:divide-neutral-800"
              >
                {notices.map((notice) => {
                  const { text, to } = describe(notice);
                  const Icon = ICONS[notice.type];
                  const isNew = notice.read_at === null;
                  return (
                    <li key={notice.id}>
                      <Link
                        to={to}
                        onClick={() => isNew && void read(notice.id)}
                        className="flex items-start gap-3 p-4 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50 sm:px-5"
                      >
                        <Icon
                          className={clsx(
                            'mt-0.5 h-5 w-5 shrink-0',
                            isNew
                              ? 'text-teal-700 dark:text-teal-400'
                              : 'text-neutral-400 dark:text-neutral-500'
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className={clsx('block break-words', isNew && 'font-medium')}>
                            {text}
                          </span>
                          <time
                            dateTime={notice.created_at}
                            className="mt-0.5 block text-sm text-neutral-600 dark:text-neutral-400"
                          >
                            {formatDate(notice.created_at, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </time>
                        </span>
                        {isNew && (
                          <span className="badge-primary shrink-0">{t('notice.isNew')}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
