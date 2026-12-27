import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Mail } from 'lucide-react';
import { invoicesApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { Dotted } from '../../shared/components/Dotted';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useInvoiceActions, useOpenPdf } from '../../shared/hooks/useInvoices';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { InvoiceKind, InvoiceRef, Sale } from '../../shared/types';
import { SendForm } from './SendForm';

interface InvoiceLineProps {
  sale: Sale;
  invoice: InvoiceRef;
  kind: InvoiceKind;
}

/** Facture ou avoir en vigueur, avec ce qu'on peut en faire. */
export function InvoiceLine({ sale, invoice, kind }: InvoiceLineProps) {
  const { t } = useI18n();
  const canManage = usePermissions()('manage_invoices');
  const { day } = useAmounts();
  const { act } = useInvoiceActions(sale.id);
  const { opening, openInvoice } = useOpenPdf();
  const [dialog, setDialog] = useState<'send' | 'cancel' | null>(null);
  const isInvoice = kind === 'invoice';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p>
          <Dotted
            parts={[
              <span className="font-medium">
                {!isInvoice && `${t('invoice.creditNote')} `}
                <bdi>{invoice.number}</bdi>
              </span>,
              day(invoice.invoice_date),
            ]}
          />
        </p>
        {invoice.sent_at && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('invoice.sentOn', { date: day(invoice.sent_at) })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          loading={opening === invoice.id}
          onClick={() => void openInvoice(invoice.id)}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          {t('invoice.open')}
          <span className="sr-only"> {invoice.number}</span>
        </Button>
        {canManage && (
          <>
            <Button size="sm" variant="outline" onClick={() => setDialog('send')}>
              <Mail className="h-4 w-4" aria-hidden="true" />
              {t('invoice.send')}
              <span className="sr-only"> {invoice.number}</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialog('cancel')}>
              {t('common.cancel')}
              <span className="sr-only"> {invoice.number}</span>
            </Button>
          </>
        )}
      </div>
      {dialog === 'send' && (
        <SendForm sale={sale} invoice={invoice} onClose={() => setDialog(null)} />
      )}
      {dialog === 'cancel' && (
        <ReasonModal
          title={t('invoice.cancelItem', { number: invoice.number })}
          hint={t('invoice.cancelHint')}
          confirmLabel={t(isInvoice ? 'invoice.cancel' : 'invoice.cancelCreditNote')}
          onConfirm={async (reason) => {
            if (await act((workspaceId) => invoicesApi.cancel(workspaceId, invoice.id, reason)))
              toast.success(t('invoice.cancelled', { number: invoice.number }));
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
