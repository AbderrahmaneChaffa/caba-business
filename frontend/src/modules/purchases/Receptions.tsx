import { useState } from 'react';
import toast from 'react-hot-toast';
import { inventoryApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useReceptions, useStockActions } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Purchase, PurchaseReception } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Arrivées d'un achat, annulées comprises : elles expliquent les mouvements du stock. */
export function Receptions({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const canCancel = usePermissions()('edit_purchases');
  const query = useReceptions(purchase.id);
  const { run } = useStockActions();
  const [cancelling, setCancelling] = useState<PurchaseReception | null>(null);

  return (
    <DetailSection id="purchase-receptions" title={t('reception.title')}>
      <QueryView query={query}>
        {(receptions) =>
          receptions.length === 0 ? (
            <p className={muted}>{t('reception.none')}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {receptions.map((reception) => (
                <Reception
                  key={reception.id}
                  reception={reception}
                  onCancel={canCancel ? () => setCancelling(reception) : undefined}
                />
              ))}
            </ul>
          )
        }
      </QueryView>
      {cancelling && (
        <ReasonModal
          title={t('reception.cancelItem', { code: cancelling.code })}
          hint={t('reception.cancelHint')}
          confirmLabel={t('reception.cancel')}
          onConfirm={async (reason) => {
            await run((workspaceId) =>
              inventoryApi.cancelReception(workspaceId, purchase.id, cancelling.id, reason)
            );
            toast.success(t('reception.cancelled'));
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </DetailSection>
  );
}

function Reception({
  reception,
  onCancel,
}: {
  reception: PurchaseReception;
  onCancel: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { day } = useAmounts();
  const { of } = useQuantities();
  const cancelled = reception.cancelled_at !== null;

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="break-words">
            <Dotted
              parts={[
                <span className="font-medium">{day(reception.received_date)}</span>,
                <span className="whitespace-nowrap">{reception.code}</span>,
                reception.warehouse.name,
              ]}
            />
          </p>
          {(reception.created_by || reception.notes) && (
            <p className={`break-words ${muted}`}>
              <Dotted parts={[reception.created_by, reception.notes]} />
            </p>
          )}
          {cancelled && (
            <p className={`mt-1 break-words ${muted}`}>
              <span className="badge-destructive">{t('exchange.cancelled')}</span>{' '}
              {t('reception.cancelledBy', {
                name: reception.cancelled_by ?? '—',
                label: reception.cancel_reason ?? '—',
              })}
            </p>
          )}
        </div>
        {onCancel && !cancelled && (
          <Button size="sm" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
            <span className="sr-only"> {reception.code}</span>
          </Button>
        )}
      </div>
      <ul className={`space-y-1 text-sm ${cancelled ? 'line-through opacity-60' : ''}`}>
        {reception.items.map(({ product, variant, quantity, quantity_missing }, index) =>
          product ? (
            <li key={index} className="flex flex-wrap justify-between gap-x-4">
              <span className="min-w-0 break-words">
                {names.product(product)}
                {variant && ` · ${variant.name}`}
              </span>
              <span className="tabular-nums">
                <bdi>{of(quantity, product.base_unit)}</bdi>
                {!isZero(quantity_missing) &&
                  ` · ${t('reception.missing', { amount: of(quantity_missing, product.base_unit) })}`}
              </span>
            </li>
          ) : (
            // Retirée de l'achat après l'annulation de cette arrivée
            <li key={index}>{t('reception.removedLine')}</li>
          )
        )}
      </ul>
    </li>
  );
}
