import { useState } from 'react';
import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { subscriptionApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { DetailSection } from '../../shared/components/Details';
import { Field } from '../../shared/components/Field';
import { FileLink } from '../../shared/components/FileLink';
import { SupportContact } from '../../shared/components/SupportContact';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useRefreshSubscription } from '../../shared/hooks/useSubscription';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SubscriptionPayment, SubscriptionState } from '../../shared/types';
import { optionalText, textOrNull, todayIn } from '../../shared/utils/forms';
import { PAYMENT_BADGES } from '../../shared/utils/paymentBadges';
import { useSubscriptionAction } from './useSubscriptionAction';
import { DateField } from '../../shared/components/DateField';

interface OpenPaymentProps {
  payment: SubscriptionPayment;
  state: SubscriptionState;
  canManage: boolean;
}

/** Paiement en cours : le virement à faire, le justificatif à envoyer, puis l'attente de la vérification. */
export function OpenPayment({ payment, state, canManage }: OpenPaymentProps) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const workspaceId = useWorkspaceId();
  const { run, isBusy } = useSubscriptionAction();
  const [isReplacing, setReplacing] = useState(false);
  const isInReview = payment.status === 'in_review';

  return (
    <DetailSection
      id="payment"
      title={t('subscription.payment', { plan: payment.plan.name })}
      actions={
        <span className={PAYMENT_BADGES[payment.status]}>
          {t(`subscription.paymentStatus.${payment.status}`)}
        </span>
      }
    >
      {payment.status === 'rejected' && (
        <Alert tone="error">
          <p className="font-semibold">{t('subscription.rejected')}</p>
          <p className="break-words">{payment.rejection_reason}</p>
        </Alert>
      )}
      <p className="text-2xl font-semibold tabular-nums tracking-tight">
        <bdi>{amount(payment.amount, payment.currency)}</bdi>
      </p>
      {isInReview ? (
        <div className="space-y-2 text-sm text-neutral-700 dark:text-neutral-300">
          <p>{t('subscription.inReview')}</p>
          {payment.file_name && (
            <FileLink
              name={payment.file_name}
              load={() => subscriptionApi.proof(workspaceId, payment.id)}
            />
          )}
        </div>
      ) : (
        <Transfer number={payment.number} transfer={state.transfer} />
      )}
      {canManage && (isReplacing || (!isInReview && state.transfer)) && (
        <ProofForm paymentId={payment.id} onSent={() => setReplacing(false)} />
      )}
      {canManage && (
        <div className="flex flex-wrap gap-3">
          {isInReview && !isReplacing && (
            <Button variant="outline" onClick={() => setReplacing(true)}>
              {t('subscription.replaceProof')}
            </Button>
          )}
          <ConfirmButton
            trigger={
              <Button variant="ghost" loading={isBusy}>
                {t('subscription.cancelPayment')}
              </Button>
            }
            question={t('subscription.cancelPaymentQuestion')}
            consequence={t(
              isInReview ? 'subscription.cancelPaymentSent' : 'subscription.cancelPaymentText'
            )}
            confirmLabel={t('subscription.cancelPayment')}
            cancelLabel={t('subscription.keepPayment')}
            onConfirm={() =>
              run(
                () => subscriptionApi.cancelPayment(workspaceId, payment.id),
                t('subscription.paymentCancelled')
              )
            }
          />
        </div>
      )}
    </DetailSection>
  );
}

/** Compte à créditer, saisi par l'administration. Tant qu'il manque, personne ne doit rien virer. */
function Transfer({
  number,
  transfer,
}: {
  number: string;
  transfer: SubscriptionState['transfer'];
}) {
  const { t } = useI18n();
  if (!transfer) {
    return (
      <Alert tone="info">
        <p>{t('subscription.noTransfer')}</p>
        <SupportContact />
      </Alert>
    );
  }
  const lines = [
    { label: t('subscription.transfer.holder'), value: transfer.holder },
    { label: t('subscription.transfer.bank'), value: transfer.bank },
    { label: t('subscription.transfer.account'), value: transfer.account, isCopied: true },
    { label: t('subscription.transfer.reason'), value: number, isCopied: true },
  ].filter(({ value }) => value);

  return (
    <div className="space-y-3 rounded-lg bg-neutral-100 p-4 dark:bg-neutral-800">
      <p className="text-sm">{t('subscription.transferText')}</p>
      <dl className="space-y-3">
        {lines.map(({ label, value, isCopied }) => (
          <div key={label} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
              <dd className="break-words font-medium">
                <bdi>{value}</bdi>
              </dd>
            </div>
            {isCopied && value && <CopyButton label={label} value={value} />}
          </div>
        ))}
      </dl>
      {transfer.note && <p className="whitespace-pre-line text-sm">{transfer.note}</p>}
    </div>
  );
}

function CopyButton({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('subscription.copied'));
    } catch {
      toast.error(t('subscription.copyFailed'));
    }
  };
  return (
    <Button size="sm" variant="outline" onClick={() => void copy()}>
      <Copy className="h-4 w-4" aria-hidden="true" />
      {t('subscription.copy')}
      <span className="sr-only"> {label}</span>
    </Button>
  );
}

function ProofForm({ paymentId, onSent }: { paymentId: string; onSent: () => void }) {
  const { t } = useI18n();
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshSubscription();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      file: z.custom<FileList>().refine((files) => files?.length === 1, t('validation.required')),
      reference: optionalText(t, 100),
      paid_on: z.string(),
    }),
    { reference: '', paid_on: '' }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async ({ file, reference, paid_on }) => {
    const [proof] = file;
    if (!proof) return;
    await subscriptionApi.sendProof(workspaceId, paymentId, {
      file: proof,
      reference: textOrNull(reference),
      paid_on: textOrNull(paid_on),
    });
    toast.success(t('subscription.proofSent'));
    onSent();
    await refresh();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <Field
        label={t('subscription.proof')}
        hint={t('document.hint')}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="[&_input]:py-2"
        error={errors.file?.message}
        {...register('file')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('subscription.reference')}
          error={errors.reference?.message}
          {...register('reference')}
        />
        <DateField
          label={t('subscription.paidOn')}
          max={todayIn(undefined)}
          error={errors.paid_on?.message}
          {...register('paid_on')}
        />
      </div>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" loading={isSubmitting}>
        {t('subscription.sendProof')}
      </Button>
    </form>
  );
}
