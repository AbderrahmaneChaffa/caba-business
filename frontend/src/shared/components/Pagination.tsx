import { useI18n } from '../i18n/I18nProvider';
import type { Paginated } from '../types';
import { Button } from './Button';

export function Pagination({
  meta,
  onPage,
}: {
  meta: Paginated<unknown>['meta'];
  onPage: (page: number) => void;
}) {
  const { t } = useI18n();
  if (meta.last_page <= 1) return null;
  return (
    <nav
      aria-label={t('common.pagination')}
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <span className="text-neutral-600 dark:text-neutral-400">
        {t('common.page', { page: meta.current_page, pages: meta.last_page, total: meta.total })}
      </span>
      <span className="flex gap-2">
        <Button
          variant="outline"
          disabled={meta.current_page <= 1}
          onClick={() => onPage(meta.current_page - 1)}
        >
          {t('common.previous')}
        </Button>
        <Button
          variant="outline"
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPage(meta.current_page + 1)}
        >
          {t('common.next')}
        </Button>
      </span>
    </nav>
  );
}
