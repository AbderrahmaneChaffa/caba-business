import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { queryKeys, teamApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { LOCALES, isLocale, useI18n, type Locale } from '../../shared/i18n/I18nProvider';
import type { WorkspaceDetails } from '../../shared/types';
import { optionalText, textOrNull } from '../../shared/utils/forms';
import { LINK_CLASS } from '../auth/AuthHeading';
import { nameField } from '../auth/schemas';
import { InvoiceSettings } from './InvoiceSettings';
import { SupportSection } from './SupportSection';

const TIMEZONES = Intl.supportedValuesOf('timeZone');

/** Réglages de l'espace, communs à toute l'équipe. */
export function Settings() {
  const { t } = useI18n();
  usePageTitle('module.settings');

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title={t('module.settings')}
        subtitle={
          <>
            {t('settings.subtitle')} {t('settings.personal')}{' '}
            <Link to="/profile" className={LINK_CLASS}>
              {t('user.profile')}
            </Link>
            .
          </>
        }
      />
      <SectionTabs
        label={t('module.settings')}
        sections={[
          {
            id: 'general',
            label: t('settings.general'),
            visible: true,
            content: <GeneralSettings />,
          },
          {
            id: 'invoices',
            label: t('module.invoices'),
            visible: true,
            content: <InvoiceSettings />,
          },
        ]}
      />
    </div>
  );
}

function GeneralSettings() {
  const workspaceId = useWorkspaceId();
  const query = useQuery({
    queryKey: queryKeys.business(workspaceId, 'details'),
    queryFn: () => teamApi.workspace(workspaceId),
  });

  return (
    <div className="space-y-6">
      <QueryView query={query}>
        {(workspace) => <SettingsForm key={workspace.id} workspace={workspace} />}
      </QueryView>
      <SupportSection />
    </div>
  );
}

function SettingsForm({ workspace }: { workspace: WorkspaceDetails }) {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      name: nameField(t),
      description: optionalText(t, 1000),
      default_locale: z.custom<Locale>(isLocale),
      timezone: z.string(),
    }),
    {
      name: workspace.name,
      description: workspace.description ?? '',
      default_locale: isLocale(workspace.default_locale) ? workspace.default_locale : locale,
      timezone: workspace.timezone,
    }
  );
  const { errors, isSubmitting } = formState;
  const currency = new Intl.DisplayNames(locale, { type: 'currency' }).of(
    workspace.default_currency
  );

  const onSubmit = submit(async (values) => {
    await teamApi.updateWorkspace(workspace.id, {
      ...values,
      description: textOrNull(values.description),
    });
    // Le nom de l'espace figure dans l'en-tête et le menu
    await queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all() });
    toast.success(t('common.saved'));
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
      <section aria-labelledby="settings-info" className="card space-y-5 p-5 sm:p-6">
        <h2 id="settings-info" className="font-semibold">
          {t('settings.info')}
        </h2>
        <Field
          label={t('settings.name')}
          autoComplete="organization"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextareaField
          label={t('common.description')}
          error={errors.description?.message}
          {...register('description')}
        />
      </section>
      <section aria-labelledby="settings-regional" className="card space-y-5 p-5 sm:p-6">
        <h2 id="settings-regional" className="font-semibold">
          {t('settings.regional')}
        </h2>
        <SelectField
          label={t('settings.locale')}
          hint={t('settings.localeHint')}
          error={errors.default_locale?.message}
          {...register('default_locale')}
        >
          {LOCALES.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('settings.timezone')}
          hint={t('settings.timezoneHint')}
          error={errors.timezone?.message}
          {...register('timezone')}
        >
          {(TIMEZONES.includes(workspace.timezone)
            ? TIMEZONES
            : [workspace.timezone, ...TIMEZONES]
          ).map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </SelectField>
        <Field
          label={t('settings.currency')}
          hint={t('settings.currencyHint')}
          value={`${currency ?? ''} (${workspace.default_currency})`}
          disabled
          readOnly
        />
      </section>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
