import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Details } from '../../shared/components/Details';
import { DecimalField, Field } from '../../shared/components/Field';
import { FileLink } from '../../shared/components/FileLink';
import { Modal } from '../../shared/components/Modal';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminPayment } from '../../shared/types';
import { isZero, parseDecimal, subtract, trimDecimal } from '../../shared/utils/decimal';
import { optionalText, positiveNumber, textOrNull } from '../../shared/utils/forms';

interface PaymentReviewProps {
  payment: AdminPayment;
  onClose: () => void;
}

/** Un paiement et sa décision : le justificatif, le montant reçu, puis accepter ou refuser. */
export function PaymentReview({ payment, onClose }: PaymentReviewProps) {
  const { t, formatDate } = useI18n();
  const { amount, day } = useAmounts();
  const queryClient = useQueryClient();
  const [isRejecting, setRejecting] = useState(false);
  const isOpen = payment.status === 'in_review' || payment.status === 'awaiting_proof';
  const long = (instant: string) => formatDate(instant, { dateStyle: 'medium' });

  const settled = (message: string) => {
    toast.success(message);
    onClose();
    return queryClient.invalidateQueries({ queryKey: queryKeys.admin() });
  };

  if (isRejecting) {
    return (
      <ReasonModal
        title={t('admin.rejectPayment', { code: payment.number })}
        hint={t('admin.rejectHint')}
        confirmLabel={t('admin.reject')}
        onConfirm={async (reason) => {
          await adminApi.rejectPayment(payment.id, reason);
          await settled(t('admin.rejected'));
        }}
        onClose={() => setRejecting(false)}
      />
    );
  }

  return (
    <Modal title={t('admin.reviewPayment', { code: payment.number })} onClose={onClose}>
      <div className="space-y-5">
        <Details
          items={[
            { label: t('admin.workspace'), value: payment.workspace.name },
            { label: t('admin.owner'), value: payment.workspace.owner },
            {
              label: t('admin.change'),
              value: `${
                payment.from_plan && payment.from_plan.id !== payment.plan.id
                  ? t('admin.changeFrom', {
                      label: payment.from_plan.name,
                      plan: payment.plan.name,
                    })
                  : payment.plan.name
              } · ${t(`admin.cycle.${payment.billing_cycle}`)}`,
            },
            {
              label: t('admin.expectedAmount'),
              value: <bdi>{amount(payment.amount, payment.currency)}</bdi>,
            },
            { label: t('admin.transferReference'), value: payment.reference },
            { label: t('admin.transferDate'), value: payment.paid_on && day(payment.paid_on) },
            {
              label: t('admin.proof'),
              value: payment.file_name ? (
                <FileLink name={payment.file_name} load={() => adminApi.proof(payment.id)} />
              ) : (
                t('admin.proofMissing')
              ),
              wide: true,
            },
            ...(payment.reviewed_at && payment.reviewed_by
              ? [
                  {
                    label: t('admin.reviewedBy'),
                    value: t('admin.reviewedByName', {
                      name: payment.reviewed_by,
                      date: long(payment.reviewed_at),
                    }),
                  },
                ]
              : []),
            ...(payment.received_amount
              ? [
                  {
                    label: t('admin.received'),
                    value: <bdi>{amount(payment.received_amount, payment.currency)}</bdi>,
                  },
                ]
              : []),
            ...(payment.period_starts_at && payment.period_ends_at
              ? [
                  {
                    label: t('admin.period'),
                    value: t('subscription.period', {
                      date: long(payment.period_starts_at),
                      label: long(payment.period_ends_at),
                    }),
                    wide: true,
                  },
                ]
              : []),
            ...(payment.rejection_reason
              ? [{ label: t('common.reason'), value: payment.rejection_reason, wide: true }]
              : []),
          ]}
        />
        {isOpen && (
          <Decision
            payment={payment}
            onApproved={() => settled(t('admin.approved'))}
            onReject={() => setRejecting(true)}
          />
        )}
      </div>
    </Modal>
  );
}

function Decision({
  payment,
  onApproved,
  onReject,
}: {
  payment: AdminPayment;
  onApproved: () => Promise<unknown>;
  onReject: () => void;
}) {
  const { t } = useI18n();
  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({
      received_amount: positiveNumber(t, 2),
      note: optionalText(t, 500).refine(
        (note) => note !== '' || payment.file_name !== null,
        t('error.proofRequired')
      ),
    }),
    { received_amount: trimDecimal(payment.amount) ?? '', note: '' }
  );
  const { errors, isSubmitting } = formState;
  const received = parseDecimal(watch('received_amount'));
  const differs = received !== null && !isZero(subtract(received, payment.amount).replace('-', ''));
  const onSubmit = submit(async ({ received_amount, note }) => {
    await adminApi.approvePayment(
      payment.id,
      parseDecimal(received_amount) ?? '',
      textOrNull(note)
    );
    await onApproved();
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="space-y-4 border-t border-neutral-200 pt-5 dark:border-neutral-800"
    >
      <DecimalField
        label={t('admin.receivedAmount')}
        error={errors.received_amount?.message}
        {...register('received_amount')}
      />
      {differs && <Alert tone="warning">{t('admin.receivedDiffers')}</Alert>}
      <Field
        label={t('admin.note')}
        hint={t('admin.noteHint')}
        error={errors.note?.message}
        {...register('note')}
      />
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="flex-1" loading={isSubmitting}>
          {t('admin.approve')}
        </Button>
        <Button variant="outline" className="flex-1" onClick={onReject}>
          {t('admin.reject')}
        </Button>
      </div>
    </form>
  );
}
