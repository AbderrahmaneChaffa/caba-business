import { useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { inventoryApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useStockActions, useTransfers } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { StockTransfer } from '../../shared/types';
import { todayIn } from '../../shared/utils/forms';
import { useQuantities } from './useQuantities';

const TONE = {
  in_transit: 'badge-warning',
  received: 'badge-success',
  cancelled: 'badge-destructive',
};

export function Transfers() {
  const { t } = useI18n();
  const { set, page } = useListParams();
  const query = useTransfers({ page });

  return (
    <QueryView query={query}>
      {({ data, meta }) =>
        data.length === 0 ? (
          <EmptyState title={t('transfer.empty')}>{t('transfer.emptyHint')}</EmptyState>
        ) : (
          <div className="space-y-6">
            <ul
              aria-label={t('stock.tab.transfers')}
              className="card divide-y divide-neutral-200 dark:divide-neutral-800"
            >
              {data.map((transfer) => (
                <Transfer key={transfer.id} transfer={transfer} />
              ))}
            </ul>
            <Pagination meta={meta} onPage={(next) => set({ page: next })} />
          </div>
        )
      }
    </QueryView>
  );
}

function Transfer({ transfer }: { transfer: StockTransfer }) {
  const { t } = useI18n();
  const canMove = usePermissions()('manage_stock_movements');
  const names = useReferenceNames();
  const { day } = useAmounts();
  const { of } = useQuantities();
  const { act } = useStockActions();
  const [arriving, setArriving] = useState(false);
  const { code, status, from, to, expected_date, received_date } = transfer;

  return (
    <li className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="break-words font-medium">
              {t('transfer.route', { name: from.name, label: to.name })}
            </span>
            <span className={TONE[status]}>{t(`transfer.status.${status}`)}</span>
          </p>
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">
            <bdi>{code}</bdi> · {day(transfer.transfer_date)}
            {status === 'in_transit' &&
              expected_date &&
              ` · ${t('transfer.expected')} : ${day(expected_date)}`}
            {received_date &&
              received_date !== transfer.transfer_date &&
              ` · ${t('transfer.arrivedOn')} : ${day(received_date)}`}
            {transfer.created_by && ` · ${transfer.created_by}`}
          </p>
          {transfer.notes && (
            <p className="mt-0.5 break-words text-sm text-neutral-600 dark:text-neutral-400">
              {transfer.notes}
            </p>
          )}
        </div>
        {canMove && status === 'in_transit' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setArriving(true)}>
              {t('transfer.arrived')}
            </Button>
            <ConfirmButton
              trigger={
                <Button size="sm" variant="outline">
                  {t('transfer.cancel')}
                </Button>
              }
              question={t('transfer.cancelQuestion', { code })}
              consequence={t('transfer.cancelHint', { name: from.name })}
              confirmLabel={t('transfer.cancel')}
              cancelLabel={t('common.close')}
              onConfirm={() =>
                act((workspaceId) => inventoryApi.cancelTransfer(workspaceId, transfer.id))
              }
            />
          </div>
        )}
      </div>
      <ul className="space-y-1 text-sm">
        {transfer.items.map(({ product, variant, quantity }) => (
          <li
            key={`${product.id}-${variant?.id ?? ''}`}
            className="flex flex-wrap justify-between gap-x-4"
          >
            <span className="min-w-0 break-words">
              {names.product(product)}
              {variant && ` · ${variant.name}`}
            </span>
            <bdi className="tabular-nums">{of(quantity, product.base_unit)}</bdi>
          </li>
        ))}
      </ul>
      {arriving && <ArrivalForm transfer={transfer} onClose={() => setArriving(false)} />}
    </li>
  );
}

function ArrivalForm({ transfer, onClose }: { transfer: StockTransfer; onClose: () => void }) {
  const { t } = useI18n();
  const { run } = useStockActions();
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const { register, submit, formError, formState } = useApiForm(
    z.object({ received_date: z.string().min(1, t('validation.required')) }),
    { received_date: today }
  );
  const onSubmit = submit(async ({ received_date }) => {
    await run((workspaceId) =>
      inventoryApi.receiveTransfer(workspaceId, transfer.id, received_date)
    );
    toast.success(t('reception.done'));
    onClose();
  });
  return (
    <Modal title={t('transfer.arrived')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('transfer.arrivedHint', { name: transfer.to.name })}
        </p>
        <Field
          label={t('transfer.arrivedOn')}
          type="date"
          min={transfer.transfer_date}
          max={today}
          error={formState.errors.received_date?.message}
          {...register('received_date')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={formState.isSubmitting}>
          {t('common.confirm')}
        </Button>
      </form>
    </Modal>
  );
}
