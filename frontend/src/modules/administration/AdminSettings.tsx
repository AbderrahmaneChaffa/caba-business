import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminPlatformSettings } from '../../shared/types';
import { optionalEmail, optionalText, textOrNull } from '../../shared/utils/forms';

export function AdminSettings() {
  const { t } = useI18n();
  usePageTitle('admin.settings');
  const query = useQuery({
    queryKey: queryKeys.admin('settings'),
    queryFn: adminApi.settings,
    staleTime: 0,
  });

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t('admin.settings')} subtitle={t('admin.settingsText')} />
      <QueryView query={query}>{(settings) => <SettingsForm settings={settings} />}</QueryView>
    </div>
  );
}

function SettingsForm({ settings }: { settings: AdminPlatformSettings }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      registrations_open: z.boolean(),
      ai_enabled: z.boolean(),
      support_email: optionalEmail(t),
      support_phone: optionalText(t, 30),
    }),
    {
      registrations_open: settings.registrations_open,
      ai_enabled: settings.ai_enabled,
      support_email: settings.support_email ?? '',
      support_phone: settings.support_phone ?? '',
    }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async (values) => {
    const next = await adminApi.updateSettings({
      registrations_open: values.registrations_open,
      ai_enabled: values.ai_enabled,
      support_email: textOrNull(values.support_email),
      support_phone: textOrNull(values.support_phone),
    });
    queryClient.setQueryData(queryKeys.admin('settings'), next);
    queryClient.setQueryData(queryKeys.platform('settings'), next);
    toast.success(t('common.saved'));
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="card space-y-5 p-5 sm:p-6"
    >
      <div>
        <CheckboxField
          label={t('admin.registrations')}
          aria-describedby="registrations-hint"
          {...register('registrations_open')}
        />
        <p id="registrations-hint" className="form-field-hint">
          {t('admin.registrationsHint')}
        </p>
      </div>
      <div>
        <CheckboxField
          label={t('admin.aiEnabled')}
          aria-describedby="ai-hint"
          {...register('ai_enabled')}
        />
        <p id="ai-hint" className="form-field-hint">
          {t('admin.aiEnabledHint')}
        </p>
      </div>
      <Field
        label={t('admin.supportEmail')}
        hint={t('admin.supportHint')}
        type="email"
        dir="ltr"
        error={errors.support_email?.message}
        {...register('support_email')}
      />
      <Field
        label={t('admin.supportPhone')}
        hint={t('admin.supportHint')}
        type="tel"
        dir="ltr"
        error={errors.support_phone?.message}
        {...register('support_phone')}
      />
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
