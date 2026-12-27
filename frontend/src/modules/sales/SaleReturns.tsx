import { useState } from 'react';
import toast from 'react-hot-toast';
import { Undo2 } from 'lucide-react';
import { salesApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMutations } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale, SaleReturn } from '../../shared/types';
import { isZero, subtract } from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';
import { InvoiceLine } from '../invoices/InvoiceLine';
import { IssueForm } from '../invoices/IssueForm';
import { ReturnForm } from './ReturnForm';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Marchandise reprise au client. Un retour annulé reste visible : il explique le stock. */
export function SaleReturns({ sale, onSaved }: { sale: Sale; onSaved: (sale: Sale) => void }) {
  const { t } = useI18n();
  const canReturn = usePermissions()('manage_returns');
  const { act } = useMutations('sales');
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<SaleReturn | null>(null);
  const returns = sale.returns ?? [];
  const isAllReturned = (sale.items ?? []).every(({ quantity_base, quantity_returned }) =>
    isZero(subtract(quantity_base, quantity_returned))
  );

  return (
    <DetailSection
      id="sale-returns"
      title={t('return.title')}
      actions={
        canReturn &&
        sale.status === 'confirmed' &&
        !isAllReturned && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            {t('return.action')}
          </Button>
        )
      }
    >
      {returns.length === 0 ? (
        <p className={muted}>{t('return.none')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {returns.map((item) => (
            <Return
              key={item.id}
              sale={sale}
              item={item}
              onCancel={canReturn ? () => setCancelling(item) : undefined}
            />
          ))}
        </ul>
      )}
      {adding && <ReturnForm sale={sale} onSaved={onSaved} onClose={() => setAdding(false)} />}
      {cancelling && (
        <ReasonModal
          title={t('return.cancelItem', { code: cancelling.code })}
          hint={t('return.cancelHint')}
          confirmLabel={t('return.cancel')}
          onConfirm={async (reason) => {
            const done = await act((workspaceId) =>
              salesApi.cancelReturn(workspaceId, sale.id, cancelling.id, reason)
            );
            if (done) toast.success(t('return.cancelled'));
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </DetailSection>
  );
}

interface ReturnProps {
  sale: Sale;
  item: SaleReturn;
  onCancel: (() => void) | undefined;
}

function Return({ sale, item, onCancel }: ReturnProps) {
  const { t } = useI18n();
  const canInvoice = usePermissions()('manage_invoices');
  const [issuing, setIssuing] = useState(false);
  const names = useReferenceNames();
  const { amount, day } = useAmounts();
  const { of } = useQuantities();
  const cancelled = item.cancelled_at !== null;

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words">
            <Dotted
              parts={[
                <span className="font-medium">{day(item.return_date)}</span>,
                <span className="whitespace-nowrap">{item.code}</span>,
                t(`return.reason.${item.reason}`),
              ]}
            />
          </p>
          <p className={`break-words ${muted}`}>
            <Dotted parts={[item.warehouse.name, item.created_by, item.notes]} />
          </p>
          {cancelled && (
            <p className={`mt-1 break-words ${muted}`}>
              <span className="badge-destructive">{t('exchange.cancelled')}</span>{' '}
              {t('purchase.paymentCancelledBy', {
                name: item.cancelled_by ?? '—',
                label: item.cancel_reason ?? '—',
              })}
            </p>
          )}
        </div>
        <div className="flex items-start gap-3">
          <bdi
            className={`whitespace-nowrap font-medium tabular-nums ${cancelled ? 'line-through opacity-60' : ''}`}
          >
            {amount(item.amount)}
          </bdi>
          {onCancel && !cancelled && (
            <Button size="sm" variant="outline" onClick={onCancel}>
              {t('common.cancel')}
              <span className="sr-only"> {item.code}</span>
            </Button>
          )}
        </div>
      </div>
      <ul className={`space-y-1 text-sm ${cancelled ? 'line-through opacity-60' : ''}`}>
        {item.items.map(
          ({ sale_item_id, product, variant, quantity, restock }) =>
            // La ligne a pu quitter la vente depuis l'annulation du retour
            product && (
              <li key={sale_item_id} className="break-words">
                <Dotted
                  parts={[
                    names.product(product),
                    variant?.name,
                    of(quantity, product.base_unit),
                    !restock && t('return.lost'),
                  ]}
                />
              </li>
            )
        )}
      </ul>
      {item.credit_note ? (
        <InvoiceLine sale={sale} invoice={item.credit_note} kind="credit_note" />
      ) : (
        // Un avoir corrige une facture : sans facture, le retour suffit
        canInvoice &&
        !cancelled &&
        sale.invoice && (
          <Button size="sm" variant="outline" onClick={() => setIssuing(true)}>
            {t('invoice.newCreditNote')}
            <span className="sr-only"> {item.code}</span>
          </Button>
        )
      )}
      {issuing && <IssueForm sale={sale} saleReturn={item} onClose={() => setIssuing(false)} />}
    </li>
  );
}
