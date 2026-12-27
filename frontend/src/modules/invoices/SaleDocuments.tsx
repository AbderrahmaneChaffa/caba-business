import { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { useOpenPdf } from '../../shared/hooks/useInvoices';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale } from '../../shared/types';
import { InvoiceLine } from './InvoiceLine';
import { IssueForm } from './IssueForm';

/** Papiers d'une vente : devis tant qu'elle est en brouillon, puis facture et bon de livraison. */
export function SaleDocuments({ sale }: { sale: Sale }) {
  const { t } = useI18n();
  const canInvoice = usePermissions()('manage_invoices');
  const { opening, openDocument } = useOpenPdf();
  const [issuing, setIssuing] = useState(false);
  const isDraft = sale.status === 'draft';
  const free = isDraft ? 'quote' : 'delivery_note';

  return (
    <DetailSection id="sale-documents" title={t('invoice.documents')}>
      {!isDraft &&
        (sale.invoice ? (
          <InvoiceLine sale={sale} invoice={sale.invoice} kind="invoice" />
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('invoice.none')}</p>
        ))}
      <div className="flex flex-wrap gap-3">
        {!isDraft && !sale.invoice && canInvoice && (
          <Button onClick={() => setIssuing(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('invoice.new')}
          </Button>
        )}
        <Button
          variant="outline"
          loading={opening === free}
          onClick={() => void openDocument(sale.id, free)}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          {t(isDraft ? 'invoice.quote' : 'invoice.deliveryNote')}
        </Button>
      </div>
      {issuing && <IssueForm sale={sale} onClose={() => setIssuing(false)} />}
    </DetailSection>
  );
}
