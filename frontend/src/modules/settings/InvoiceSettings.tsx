import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Upload } from 'lucide-react';
import { z } from 'zod';
import { invoicesApi, queryKeys, toApiFailure } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { Field } from '../../shared/components/Field';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useInvoiceSettings } from '../../shared/hooks/useInvoices';
import { LOCALES, isLocale, useI18n, type Locale } from '../../shared/i18n/I18nProvider';
import {
  INVOICE_IDENTITY,
  type InvoiceIdentity,
  type InvoiceSettings as Settings,
} from '../../shared/types';
import { optionalEmail, optionalText, textOrNull } from '../../shared/utils/forms';

/** Ce qui s'imprime sur les factures. Les factures déjà faites ne changent pas. */
export function InvoiceSettings() {
  return (
    <QueryView query={useInvoiceSettings()}>
      {(settings) => (
        <div className="space-y-6">
          <LogoCard hasLogo={settings.has_logo} />
          <IdentityForm settings={settings} />
        </div>
      )}
    </QueryView>
  );
}

function useSaved() {
  const queryClient = useQueryClient();
  const workspaceId = useWorkspaceId();
  return (settings: Settings) =>
    queryClient.setQueryData(queryKeys.business(workspaceId, 'invoiceSettings'), settings);
}

function LogoCard({ hasLogo }: { hasLogo: boolean }) {
  const { t } = useI18n();
  const workspaceId = useWorkspaceId();
  const errorMessage = useErrorMessage();
  const saved = useSaved();
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);
  const [sending, setSending] = useState(false);
  const logo = useQuery({
    queryKey: queryKeys.business(workspaceId, 'invoiceLogo', version),
    queryFn: () => invoicesApi.logo(workspaceId),
    enabled: hasLogo,
  }).data;
  const [source, setSource] = useState<string>();

  useEffect(() => {
    if (!hasLogo || !logo) return setSource(undefined);
    const url = URL.createObjectURL(logo);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [hasLogo, logo]);

  const send = async (file: File) => {
    setSending(true);
    try {
      saved(await invoicesApi.uploadLogo(workspaceId, file));
      setVersion((current) => current + 1);
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(toApiFailure(error).fields.logo ?? errorMessage(error), { duration: 8000 });
    }
    setSending(false);
    if (input.current) input.current.value = '';
  };
  const remove = async () => {
    try {
      saved(await invoicesApi.removeLogo(workspaceId));
      toast.success(t('common.deleted'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <section aria-labelledby="invoice-logo" className="card space-y-4 p-5 sm:p-6">
      <h2 id="invoice-logo" className="font-semibold">
        {t('invoiceSettings.logo')}
      </h2>
      {source && (
        // Les factures sont blanches : un logo se juge sur ce fond, même en thème sombre
        <div className="w-fit rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-700">
          <img src={source} alt={t('invoiceSettings.logo')} className="max-h-24 max-w-full" />
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" loading={sending} onClick={() => input.current?.click()}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          {t(hasLogo ? 'invoiceSettings.changeLogo' : 'invoiceSettings.addLogo')}
        </Button>
        {hasLogo && <DeleteButton name={t('invoiceSettings.logo')} onDelete={remove} />}
        <input
          ref={input}
          type="file"
          tabIndex={-1}
          aria-label={t('invoiceSettings.addLogo')}
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void send(file);
          }}
        />
      </div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('invoiceSettings.logoHint')}
      </p>
    </section>
  );
}

function IdentityForm({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const workspaceId = useWorkspaceId();
  const saved = useSaved();
  const text = optionalText(t, 255);
  const prefix = z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{0,7}$/, t('invoiceSettings.prefixRule'));
  const identity = Object.fromEntries(
    INVOICE_IDENTITY.map((name) => [name, settings[name] ?? ''])
  ) as Record<keyof InvoiceIdentity, string>;
  const { register, submit, formError, formState, watch } = useApiForm(
    z.object({
      ...(Object.fromEntries(INVOICE_IDENTITY.map((name) => [name, text])) as Record<
        keyof InvoiceIdentity,
        typeof text
      >),
      email: optionalEmail(t),
      tax_label: optionalText(t, 40),
      footer: optionalText(t, 1000),
      language: z.custom<Locale>(isLocale),
      invoice_prefix: prefix,
      credit_note_prefix: prefix,
      first_number: z.string().regex(/^[1-9]\d{0,5}$/, t('validation.number')),
    }),
    {
      ...identity,
      tax_label: settings.tax_label ?? '',
      footer: settings.footer ?? '',
      language: settings.language,
      invoice_prefix: settings.invoice_prefix,
      credit_note_prefix: settings.credit_note_prefix,
      first_number: String(settings.first_number),
    }
  );
  const { errors, isSubmitting } = formState;
  const year = settings.next_number.split('-')[1] ?? '';
  // Aperçu du prochain numéro pendant la saisie
  const last = settings.next_number.split('-')[2] ?? '0001';
  const next = settings.can_set_first_number ? watch('first_number').padStart(4, '0') : last;

  const onSubmit = submit(async ({ first_number, ...values }) => {
    const payload = Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, textOrNull(value)])
    );
    saved(
      await invoicesApi.saveSettings(workspaceId, {
        ...payload,
        ...(settings.can_set_first_number ? { first_number: Number(first_number) } : {}),
      })
    );
    toast.success(t('common.saved'));
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
      <section aria-labelledby="invoice-identity" className="card space-y-5 p-5 sm:p-6">
        <div>
          <h2 id="invoice-identity" className="font-semibold">
            {t('invoiceSettings.identity')}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('invoiceSettings.identityHint')}
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {INVOICE_IDENTITY.map((name) => (
            <Field
              key={name}
              label={t(`invoiceSettings.${name}`)}
              type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
              error={errors[name]?.message}
              {...register(name)}
            />
          ))}
        </div>
      </section>
      <section aria-labelledby="invoice-numbers" className="card space-y-5 p-5 sm:p-6">
        <h2 id="invoice-numbers" className="font-semibold">
          {t('invoiceSettings.numbers')}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t('invoiceSettings.invoice_prefix')}
            dir="ltr"
            error={errors.invoice_prefix?.message}
            {...register('invoice_prefix')}
          />
          <Field
            label={t('invoiceSettings.credit_note_prefix')}
            dir="ltr"
            error={errors.credit_note_prefix?.message}
            {...register('credit_note_prefix')}
          />
          <Field
            label={t('invoiceSettings.first_number', { year })}
            inputMode="numeric"
            hint={t(
              settings.can_set_first_number
                ? 'invoiceSettings.firstNumberHint'
                : 'invoiceSettings.firstNumberFixed'
            )}
            disabled={!settings.can_set_first_number}
            error={errors.first_number?.message}
            {...register('first_number')}
          />
        </div>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('invoiceSettings.next', {
            number: `${watch('invoice_prefix').trim().toUpperCase()}-${year}-${next}`,
          })}
        </p>
      </section>
      <section aria-labelledby="invoice-print" className="card space-y-5 p-5 sm:p-6">
        <h2 id="invoice-print" className="font-semibold">
          {t('invoiceSettings.print')}
        </h2>
        <SelectField
          label={t('invoice.language')}
          hint={t('invoiceSettings.languageHint')}
          error={errors.language?.message}
          {...register('language')}
        >
          {LOCALES.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <Field
          label={t('invoiceSettings.tax_label')}
          hint={t('invoiceSettings.taxLabelHint')}
          error={errors.tax_label?.message}
          {...register('tax_label')}
        />
        <TextareaField
          label={t('invoiceSettings.footer')}
          hint={t('invoiceSettings.footerHint')}
          error={errors.footer?.message}
          {...register('footer')}
        />
      </section>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
