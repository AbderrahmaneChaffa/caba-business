import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { adminApi, queryKeys } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { Button } from '../../../shared/components/Button';
import { CheckboxField } from '../../../shared/components/CheckboxField';
import { Field } from '../../../shared/components/Field';
import { QueryView } from '../../../shared/components/QueryView';
import { useApiForm } from '../../../shared/hooks/useApiForm';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminPlatformSettings } from '../../../shared/types';

/** Ouverture au public et contrôles. Seuls ces réglages sont envoyés : les autres ne bougent pas. */
export function MarketSettings({ query }: { query: UseQueryResult<AdminPlatformSettings> }) {
  return <QueryView query={query}>{(settings) => <Form settings={settings} />}</QueryView>;
}

const SWITCHES = [
  { name: 'market_open', label: 'adminMarket.open', hint: 'adminMarket.openHint' },
  {
    name: 'market_review_stores',
    label: 'adminMarket.reviewStores',
    hint: 'adminMarket.reviewStoresHint',
  },
  {
    name: 'market_review_listings',
    label: 'adminMarket.reviewListings',
    hint: 'adminMarket.reviewListingsHint',
  },
] as const;

function Form({ settings }: { settings: AdminPlatformSettings }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const isHours = (text: string) =>
    /^\d{1,3}$/.test(text) && Number(text) >= 1 && Number(text) <= 720;
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      market_open: z.boolean(),
      market_review_stores: z.boolean(),
      market_review_listings: z.boolean(),
      market_order_hours: z.string().trim().refine(isHours, t('adminMarket.hoursWrong')),
    }),
    { ...settings, market_order_hours: String(settings.market_order_hours) }
  );
  const onSubmit = submit(async (values) => {
    const next = await adminApi.updateSettings({
      ...values,
      market_order_hours: Number(values.market_order_hours),
    });
    queryClient.setQueryData(queryKeys.admin('settings'), next);
    // La vitrine s'ouvre ou se ferme aussi dans cet onglet
    await queryClient.invalidateQueries({ queryKey: queryKeys.market() });
    toast.success(t('common.saved'));
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="card max-w-2xl space-y-5 p-5 sm:p-6"
    >
      {SWITCHES.map(({ name, label, hint }) => (
        <div key={name}>
          <CheckboxField label={t(label)} aria-describedby={`${name}-hint`} {...register(name)} />
          <p id={`${name}-hint`} className="form-field-hint">
            {t(hint)}
          </p>
        </div>
      ))}
      <Field
        label={t('adminMarket.orderHours')}
        hint={t('adminMarket.orderHoursHint')}
        inputMode="numeric"
        dir="ltr"
        error={formState.errors.market_order_hours?.message}
        className="max-w-xs"
        {...register('market_order_hours')}
      />
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('adminMarket.plansHint')}{' '}
        <Link to="/admin/plans" className="underline">
          {t('admin.plans')}
        </Link>
      </p>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={formState.isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
