import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { SUBSCRIPTION_STATUSES, type AdminSubscription } from '../../shared/types';
import { requiredText } from '../../shared/utils/forms';
import { useAdminPlans } from './adminQueries';
import { DateField } from '../../shared/components/DateField';

const dayOf = (instant: string | null) =>
  instant
    ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date(instant))
    : '';

interface SubscriptionModalProps {
  subscription: AdminSubscription;
  onClose: () => void;
}

/** Correction à la main : prolonger un essai, activer après un paiement, changer d'offre. */
export function SubscriptionModal({ subscription, onClose }: SubscriptionModalProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const plans = useAdminPlans();
  const { register, submit, watch, formError, formState } = useApiForm(
    z
      .object({
        plan_id: z.string(),
        status: z.enum(SUBSCRIPTION_STATUSES),
        billing_cycle: z.enum(['monthly', 'yearly']),
        ends_at: z.string(),
        reason: requiredText(t, 500),
      })
      .refine(({ status, ends_at }) => ends_at || status === 'cancelled' || status === 'expired', {
        path: ['ends_at'],
        message: t('validation.required'),
      }),
    {
      plan_id: subscription.plan.id,
      status: subscription.status,
      billing_cycle: subscription.billing_cycle,
      ends_at: dayOf(subscription.ends_at),
      reason: '',
    }
  );
  const { errors, isSubmitting } = formState;
  // Offre retirée de la vente : elle reste choisie, sans être proposée aux autres
  const options = (plans.data ?? [subscription.plan]).filter(
    (plan) => plan.id === subscription.plan.id || !('is_active' in plan) || plan.is_active
  );

  const onSubmit = submit(async (values) => {
    await adminApi.updateSubscription(subscription.id, {
      ...values,
      ends_at: values.ends_at || null,
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin() });
    toast.success(t('admin.subscriptionSaved'));
    onClose();
  });

  return (
    <Modal
      title={t('admin.editSubscription', { name: subscription.workspace.name })}
      onClose={onClose}
    >
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('admin.editSubscriptionHint')}
        </p>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t('admin.plan')}
            error={errors.plan_id?.message}
            options={options.map(({ id, name }) => ({ value: id, label: name }))}
            {...register('plan_id')}
          />
          <SelectField
            label={t('common.status')}
            error={errors.status?.message}
            options={SUBSCRIPTION_STATUSES.map((status) => ({
              value: status,
              label: t(`admin.subscriptionStatus.${status}`),
            }))}
            {...register('status')}
          />
          <SelectField
            label={t('admin.cycle')}
            error={errors.billing_cycle?.message}
            options={(['monthly', 'yearly'] as const).map((cycle) => ({
              value: cycle,
              label: t(`admin.cycle.${cycle}`),
            }))}
            {...register('billing_cycle')}
          />
          <DateField
            label={t('admin.endsAt')}
            error={errors.ends_at?.message}
            {...register('ends_at')}
          />
        </div>
        <Field label={t('common.reason')} error={errors.reason?.message} {...register('reason')} />
        <Button
          type="submit"
          fullWidth
          loading={isSubmitting}
          variant={['cancelled', 'expired'].includes(watch('status')) ? 'destructive' : 'primary'}
        >
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
