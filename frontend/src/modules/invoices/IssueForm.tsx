import toast from 'react-hot-toast';
import { z } from 'zod';
import { invoicesApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useInvoiceActions, useInvoiceSettings } from '../../shared/hooks/useInvoices';
import { LOCALES, isLocale, useI18n, type Locale } from '../../shared/i18n/I18nProvider';
import type { Sale, SaleReturn } from '../../shared/types';
import { todayIn } from '../../shared/utils/forms';

interface IssueFormProps {
  sale: Sale;
  /** Présent : un avoir pour ce retour. Absent : la facture de la vente. */
  saleReturn?: SaleReturn;
  onClose: () => void;
}

/** Une facture émise ne se modifie plus : la date et la langue se choisissent maintenant. */
export function IssueForm({ sale, saleReturn, onClose }: IssueFormProps) {
  const { t, locale } = useI18n();
  const { currentWorkspace } = useWorkspace();
  const settings = useInvoiceSettings().data;
  const { store } = useInvoiceActions(sale.id);
  const { register, submit, formError, formState, watch } = useApiForm(
    z.object({
      invoice_date: z.string().min(1, t('validation.required')),
      language: z.union([z.literal(''), z.custom<Locale>(isLocale)]),
    }),
    { invoice_date: todayIn(currentWorkspace?.timezone), language: '' }
  );
  const { errors, isSubmitting } = formState;
  const usual = settings?.language ?? locale;
  const onSubmit = submit(async (values) => {
    let number = '';
    await store(async (workspaceId) => {
      const issued = await invoicesApi.issue(workspaceId, {
        ...(saleReturn ? { sale_return_id: saleReturn.id } : { sale_id: sale.id }),
        invoice_date: values.invoice_date,
        // Vide : langue habituelle, ou celle de la facture que corrige l'avoir
        language: values.language || undefined,
      });
      number = issued.number;
    });
    toast.success(t('invoice.issued', { number }));
    onClose();
  });

  return (
    <Modal title={saleReturn ? t('invoice.newCreditNote') : t('invoice.new')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {settings && !settings.legal_name && !saleReturn && (
          <Alert tone="info">{t('invoice.noIdentity')}</Alert>
        )}
        <Field
          label={t('invoice.date')}
          type="date"
          min={sale.sale_date}
          error={errors.invoice_date?.message}
          {...register('invoice_date')}
        />
        <SelectField
          label={t('invoice.language')}
          error={errors.language?.message}
          {...register('language')}
        >
          <option value="">
            {saleReturn
              ? t('invoice.sameLanguage')
              : LOCALES.find(({ code }) => code === usual)?.name}
          </option>
          {LOCALES.filter(({ code }) => !!saleReturn || code !== usual).map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('invoice.frozenHint')}</p>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting} disabled={!watch('invoice_date')}>
          {saleReturn ? t('invoice.newCreditNote') : t('invoice.new')}
        </Button>
      </form>
    </Modal>
  );
}
