import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePage } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { isZero } from '../../shared/utils/decimal';
import { ExpenseBadges } from './ExpenseBadges';

interface ExpenseListProps {
  /** Fiche dont on montre les dépenses. */
  by: 'trip_id' | 'purchase_id';
  id: string;
  /** Faux pour un voyage ou un achat annulé. */
  canAdd: boolean;
}

/** Dernières dépenses d'un voyage ou d'un achat, dans sa fiche. */
export function ExpenseList({ by, id, canAdd }: ExpenseListProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, day } = useAmounts();
  const query = usePage('expenses', { [by]: id, per_page: 5 });

  return (
    <DetailSection
      id="expenses"
      title={t(by === 'trip_id' ? 'module.expenses' : 'expense.ofPurchase')}
      actions={
        canAdd &&
        can('create_expenses') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/expenses/new?${by}=${id}`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('expense.new')}
            </Link>
          </Button>
        )
      }
    >
      <QueryView query={query}>
        {({ items, meta, totals }) =>
          items.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t(by === 'trip_id' ? 'expense.empty' : 'expense.noneForPurchase')}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {items.map((expense) => (
                  <li key={expense.id} className="flex items-start justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <Link
                        to={`/expenses/${expense.id}`}
                        className="break-words font-medium hover:underline"
                      >
                        {expense.vendor ?? names.expenseCategory(expense.category)}
                      </Link>
                      <span className="mb-1.5 block text-sm text-neutral-600 dark:text-neutral-400">
                        {expense.vendor && `${names.expenseCategory(expense.category)} · `}
                        {day(expense.expense_date)}
                      </span>
                      <ExpenseBadges expense={expense} />
                    </span>
                    <span className="text-end tabular-nums">
                      <bdi className="block whitespace-nowrap font-medium">
                        {amount(expense.amount, expense.currency.code)}
                      </bdi>
                      {!expense.currency.is_base && (
                        <bdi className="block whitespace-nowrap text-sm text-neutral-600 dark:text-neutral-400">
                          {amount(expense.amount_dzd)}
                        </bdi>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {totals?.total_dzd && !isZero(totals.total_dzd) && (
                <p className="flex justify-between gap-4 border-t border-neutral-200 pt-3 font-semibold tabular-nums dark:border-neutral-800">
                  {t('expense.approvedTotal')} <bdi>{amount(totals.total_dzd)}</bdi>
                </p>
              )}
              {meta.last_page > 1 && (
                <Link to={`/expenses?${by}=${id}`} className="text-sm underline">
                  {t('expense.all', { count: meta.total })}
                </Link>
              )}
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
