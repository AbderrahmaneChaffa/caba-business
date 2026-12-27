import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Pencil } from 'lucide-react';
import { catalogApi, toApiFailure } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection, Details } from '../../shared/components/Details';
import { Documents } from '../../shared/components/Documents';
import { Modal } from '../../shared/components/Modal';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useItem, useMutations } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Expense, ExpenseAllocation } from '../../shared/types';
import { divide, trimDecimal } from '../../shared/utils/decimal';
import { allocationPayload, type AllocationValue } from './allocation';
import { AllocationFields } from './AllocationFields';
import { ExpenseBadges } from './ExpenseBadges';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

export function ExpensePage() {
  const { id } = useParams();
  const query = useItem('expenses', id);
  usePageTitle('module.expenses');

  return <QueryView query={query}>{(expense) => <ExpenseDetails expense={expense} />}</QueryView>;
}

function ExpenseDetails({ expense }: { expense: Expense }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, day, rate } = useAmounts();
  const { trip, purchase, currency } = expense;
  const category = names.expenseCategory(expense.category);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={expense.vendor ?? category}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{expense.code}</bdi>
            <ExpenseBadges expense={expense} />
          </span>
        }
        back={{ to: '/expenses', label: t('module.expenses') }}
        actions={<ExpenseActions expense={expense} />}
      />
      {expense.status === 'submitted' && <Alert tone="info">{t('expense.pendingNotice')}</Alert>}
      {expense.status === 'rejected' && (
        <Alert tone="warning">
          {t('expense.rejectedBy', {
            name: expense.rejected_by ?? '—',
            label: expense.rejection_reason ?? '—',
          })}
        </Alert>
      )}
      {expense.status === 'cancelled' && (
        <Alert tone="warning">
          {t('expense.cancelledBy', {
            name: expense.cancelled_by ?? '—',
            label: expense.cancel_reason ?? '—',
          })}
        </Alert>
      )}

      <DetailSection id="expense-info" title={t('expense.info')}>
        <p className="tabular-nums">
          <bdi className="text-2xl font-semibold">{amount(expense.amount, currency.code)}</bdi>
          {!currency.is_base && (
            <span className={`block ${muted}`}>
              <bdi>{amount(expense.amount_dzd)}</bdi> (
              <bdi>
                1 {currency.code} = {rate(expense.exchange_rate)} {t('common.dzd')}
              </bdi>
              )
            </span>
          )}
        </p>
        <Details
          items={[
            { label: t('expense.category'), value: category },
            { label: t('expense.date'), value: day(expense.expense_date) },
            {
              label: t('trip.trip'),
              value:
                trip &&
                (can('view_trips') ? (
                  <Link to={`/trips/${trip.id}`} className="underline">
                    {trip.name}
                  </Link>
                ) : (
                  trip.name
                )),
            },
            {
              label: t('expense.purchase'),
              value: purchase ? (
                can('view_purchases') ? (
                  <Link to={`/purchases/${purchase.id}`} className="underline">
                    <bdi>{purchase.code}</bdi>
                  </Link>
                ) : (
                  <bdi>{purchase.code}</bdi>
                )
              ) : (
                t(trip ? 'expense.wholeTrip' : 'expense.noPurchase')
              ),
            },
            {
              label: t('expense.receiptNumber'),
              value: expense.vendor_invoice_number && <bdi>{expense.vendor_invoice_number}</bdi>,
            },
            {
              label: t('expense.enteredBy'),
              value:
                expense.created_by &&
                (expense.approved_by && expense.approved_by !== expense.created_by
                  ? `${expense.created_by} · ${t('expense.approvedBy', { name: expense.approved_by })}`
                  : expense.created_by),
            },
            { label: t('common.notes'), value: expense.notes, wide: true },
          ]}
        />
      </DetailSection>

      <Allocation expense={expense} />
      <Documents
        owner="expenses"
        id={expense.id}
        canEdit={can('edit_expenses')}
        defaultType="receipt"
      />
    </div>
  );
}

function ExpenseActions({ expense }: { expense: Expense }) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const { act, remove } = useMutations('expenses');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'reject' | 'cancel' | null>(null);
  const { status } = expense;
  const undecided = status === 'submitted' || status === 'rejected';

  const run = async (action: 'approve' | 'reject' | 'cancel', payload = {}) => {
    setBusy(true);
    await act((workspaceId) => catalogApi.updateExpense(workspaceId, expense.id, action, payload));
    setBusy(false);
  };

  return (
    <>
      {can('approve_expenses') && undecided && (
        <Button loading={busy} onClick={() => void run('approve')}>
          {t('expense.approve')}
        </Button>
      )}
      {can('approve_expenses') && status === 'submitted' && (
        <Button variant="outline" onClick={() => setDialog('reject')}>
          {t('expense.reject')}
        </Button>
      )}
      {can('edit_expenses') && status !== 'cancelled' && (
        <Button asChild variant="outline">
          <Link to={`/expenses/${expense.id}/edit`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t('common.edit')}
          </Link>
        </Button>
      )}
      {can('approve_expenses') && status === 'approved' && (
        <Button variant="outline" onClick={() => setDialog('cancel')}>
          {t('expense.cancel')}
        </Button>
      )}
      {can('delete_expenses') && undecided && (
        <DeleteButton
          name={expense.code}
          onDelete={async () => {
            if (await remove(expense.id)) void navigate('/expenses', { replace: true });
          }}
        />
      )}
      {dialog && (
        <ReasonModal
          title={t(dialog === 'reject' ? 'expense.rejectItem' : 'expense.cancelItem', {
            code: expense.code,
          })}
          hint={t(dialog === 'reject' ? 'expense.rejectHint' : 'expense.cancelHint')}
          confirmLabel={t(dialog === 'reject' ? 'expense.reject' : 'expense.cancel')}
          onConfirm={(reason) => run(dialog, { reason })}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** Part de la dépense portée par chaque produit, telle qu'enregistrée. */
function Allocation({ expense }: { expense: Expense }) {
  const { t } = useI18n();
  const can = usePermissions();
  const [editing, setEditing] = useState(false);
  const attached = expense.trip_id !== null || expense.purchase_id !== null;
  const open = expense.status === 'submitted' || expense.status === 'approved';
  const allocations = expense.allocations ?? [];

  return (
    <DetailSection
      id="expense-allocation"
      title={t('expense.allocation')}
      actions={
        attached &&
        open &&
        can('allocate_expenses') && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            {t('expense.changeAllocation')}
          </Button>
        )
      }
    >
      <p>
        {attached ? t(`expense.method.${expense.allocation_type}`) : t('expense.overhead')}
        {attached && expense.allocation_type === 'none' && (
          <span className={`block ${muted}`}>{t('expense.methodHint.none')}</span>
        )}
      </p>
      {expense.allocation_issue && (
        <Alert tone="warning">{t(`expense.issue.${expense.allocation_issue}`)}</Alert>
      )}
      {allocations.length > 0 && <AllocationTable allocations={allocations} total={expense} />}
      {expense.status === 'submitted' && attached && expense.allocation_type !== 'none' && (
        <p className={muted}>{t('expense.allocatedOnApproval')}</p>
      )}
      {editing && <AllocationModal expense={expense} onClose={() => setEditing(false)} />}
    </DetailSection>
  );
}

function AllocationTable({
  allocations,
  total,
}: {
  allocations: ExpenseAllocation[];
  total: Expense;
}) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount, unitAmount, quantity, rate } = useAmounts();

  return (
    <table className="table tabular-nums">
      <thead className="table-header">
        <tr>
          <th className="table-head">{t('expense.product')}</th>
          <th className="table-head hidden text-end sm:table-cell">{t('expense.percent')}</th>
          <th className="table-head text-end">{t('expense.share')}</th>
        </tr>
      </thead>
      <tbody>
        {allocations.map((part) => (
          <tr key={part.purchase_item_id} className="table-row">
            <td className="table-data">
              <span className="break-words font-medium">
                {names.product(part.product)}
                {part.variant && ` · ${part.variant}`}
              </span>
              <span className={`block ${muted}`}>
                <bdi>{part.purchase.code}</bdi> ·{' '}
                <bdi>
                  {quantity(part.quantity_base)} {part.base_unit}
                </bdi>
              </span>
            </td>
            <td className="table-data hidden text-end sm:table-cell">
              <bdi>{rate(part.percentage)} %</bdi>
            </td>
            <td className="table-data text-end">
              <bdi className="whitespace-nowrap font-medium">{amount(part.amount_dzd)}</bdi>
              <bdi className={`block whitespace-nowrap ${muted}`}>
                {unitAmount(divide(part.amount_dzd, part.quantity_base, 6))} / {part.base_unit}
              </bdi>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-semibold">
          <th scope="row" className="px-4 py-3 text-start">
            {t('expense.total')}
          </th>
          <td className="hidden sm:table-cell" />
          <td className="px-4 py-3 text-end">
            <bdi className="whitespace-nowrap">{amount(total.amount_dzd)}</bdi>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

function AllocationModal({ expense, onClose }: { expense: Expense; onClose: () => void }) {
  const { t } = useI18n();
  const { store } = useMutations('expenses');
  const errorMessage = useErrorMessage();
  const [value, setValue] = useState<AllocationValue>({
    method: expense.allocation_type,
    parts: Object.fromEntries(
      Object.entries(expense.manual_parts ?? {}).map(([id, part]) => [id, trimDecimal(part)])
    ),
  });
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await store((workspaceId) =>
        catalogApi.updateExpense(workspaceId, expense.id, 'allocation', allocationPayload(value))
      );
      toast.success(t('common.saved'));
      onClose();
    } catch (failure) {
      setError(Object.values(toApiFailure(failure).fields)[0] ?? errorMessage(failure));
      setSaving(false);
    }
  };

  return (
    <Modal title={t('expense.changeAllocation')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        <AllocationFields
          scope={{ trip_id: expense.trip_id ?? '', purchase_id: expense.purchase_id ?? '' }}
          amount={expense.amount}
          currency={expense.currency.code}
          value={value}
          onChange={(next) => {
            setError(undefined);
            setValue(next);
          }}
          error={error}
        />
        <Button type="submit" fullWidth loading={saving}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
