import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Expense, ExpenseStatus } from '../../shared/types';

const STATUS: Record<ExpenseStatus, string> = {
  submitted: 'badge-warning',
  approved: 'badge-success',
  rejected: 'badge-destructive',
  cancelled: 'badge-secondary',
};

/** Avancement d'une dépense, et ce qui reste à compléter. */
export function ExpenseBadges({ expense }: { expense: Expense }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <span className={STATUS[expense.status]}>{t(`expense.status.${expense.status}`)}</span>
      {expense.allocation_issue && <span className="badge-warning">{t('expense.toAllocate')}</span>}
      {expense.is_estimated && <span className="badge-secondary">{t('expense.estimated')}</span>}
    </span>
  );
}
