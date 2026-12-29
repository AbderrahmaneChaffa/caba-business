import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DecimalField, Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminPlan as Plan } from '../../shared/types';
import { isNegative, parseDecimal } from '../../shared/utils/decimal';
import { optionalText, requiredText, textOrNull } from '../../shared/utils/forms';
import { labelFor } from './adminLabels';
import { useAdminPlans } from './adminQueries';

/**
 * Ce qu'une offre change vraiment. Les autres valeurs enregistrées avec elle (modules ouverts à tous,
 * fonctions pas encore développées) sont conservées telles quelles.
 */
const LIMITS = [
  'max_users',
  'max_trips',
  'max_products',
  'max_storage_mb',
  'max_ai_tokens_monthly',
] as const;
const SWITCHES = [
  'ai_extraction',
  'voice_assistant',
  'ocr',
  'multi_currency',
  'online_store',
  'priority_support',
] as const;

export function AdminPlan() {
  const { t } = useI18n();
  const { id } = useParams();
  const query = useAdminPlans();
  usePageTitle('admin.plans');
  return (
    <QueryView query={query}>
      {(plans) => {
        const plan = plans.find((item) => item.id === id);
        return plan ? (
          <PlanForm key={plan.id} plan={plan} />
        ) : (
          <Alert tone="error">{t('error.notFound')}</Alert>
        );
      }}
    </QueryView>
  );
}

/** « 990.000000 » → « 990 », « 990.500000 » → « 990.50 » */
const price = (value: string) => {
  const [whole = '0', cents = ''] = value.split('.');
  return /^0*$/.test(cents) ? whole : `${whole}.${cents.slice(0, 2)}`;
};

function PlanForm({ plan }: { plan: Plan }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const money = z.string().superRefine((value, context) => {
    const number = parseDecimal(value);
    if (number === null || isNegative(number))
      context.addIssue({ code: 'custom', message: t('validation.number') });
    else if ((number.split('.')[1] ?? '').length > 2)
      context.addIssue({ code: 'custom', message: t('validation.decimals', { decimals: 2 }) });
  });
  const whole = z.string().regex(/^\s*\d+\s*$/, t('validation.number'));
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      name: requiredText(t, 100),
      description: optionalText(t, 500),
      price_monthly: money,
      price_yearly: money,
      trial_days: whole,
      is_active: z.boolean(),
      limits: z.record(z.string(), whole),
      features: z.record(z.string(), z.boolean()),
      reason: requiredText(t, 500),
    }),
    {
      name: plan.name,
      description: plan.description ?? '',
      price_monthly: price(plan.price_monthly),
      price_yearly: price(plan.price_yearly),
      trial_days: String(plan.trial_days),
      is_active: plan.is_active,
      limits: Object.fromEntries(
        Object.entries(plan.limits).map(([key, value]) => [key, String(value)])
      ),
      features: plan.features,
      reason: '',
    }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    await adminApi.updatePlan(plan.id, {
      ...values,
      description: textOrNull(values.description),
      price_monthly: parseDecimal(values.price_monthly) ?? '0',
      price_yearly: parseDecimal(values.price_yearly) ?? '0',
      trial_days: Number(values.trial_days),
      limits: Object.fromEntries(
        Object.entries(values.limits).map(([key, value]) => [key, Number(value)])
      ),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin() });
    // La page d'accueil lit les mêmes offres
    await queryClient.invalidateQueries({ queryKey: queryKeys.plans() });
    toast.success(t('admin.planSaved'));
    navigate('/admin/plans');
  });

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        back={{ to: '/admin/plans', label: t('admin.plans') }}
        title={t('admin.editPlan', { name: plan.name })}
        subtitle={t('admin.plansText')}
      />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <div className="card space-y-5 p-5 sm:p-6">
          <Field label={t('admin.planName')} error={errors.name?.message} {...register('name')} />
          <Field
            label={t('admin.planDescription')}
            error={errors.description?.message}
            {...register('description')}
          />
          <div className="grid gap-5 sm:grid-cols-3">
            <DecimalField
              label={t('admin.priceMonthly')}
              error={errors.price_monthly?.message}
              {...register('price_monthly')}
            />
            <DecimalField
              label={t('admin.priceYearly')}
              error={errors.price_yearly?.message}
              {...register('price_yearly')}
            />
            <DecimalField
              label={t('admin.trialDays')}
              error={errors.trial_days?.message}
              {...register('trial_days')}
            />
          </div>
          <CheckboxField label={t('admin.planActive')} {...register('is_active')} />
          {errors.is_active && (
            <p role="alert" className="form-field-error">
              {errors.is_active.message}
            </p>
          )}
        </div>

        <fieldset className="card p-5 sm:p-6">
          <legend className="float-start mb-4 w-full font-semibold">{t('admin.limits')}</legend>
          <div className="clear-both grid gap-5 sm:grid-cols-2">
            {LIMITS.filter((key) => key in plan.limits).map((key) => (
              <DecimalField
                key={key}
                label={labelFor(t, 'admin.limit', key)}
                error={errors.limits?.[key]?.message}
                {...register(`limits.${key}`)}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="card p-5 sm:p-6">
          <legend className="float-start mb-2 w-full font-semibold">
            {t('admin.featuresLabel')}
          </legend>
          <div className="clear-both grid sm:grid-cols-2">
            {SWITCHES.filter((key) => key in plan.features).map((key) => (
              <CheckboxField
                key={key}
                label={labelFor(t, 'admin.feature', key)}
                {...register(`features.${key}`)}
              />
            ))}
          </div>
        </fieldset>

        <Field label={t('common.reason')} error={errors.reason?.message} {...register('reason')} />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </div>
  );
}
