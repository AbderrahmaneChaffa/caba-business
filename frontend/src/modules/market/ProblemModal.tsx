import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Modal } from '../../shared/components/Modal';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ClaimReason, ReportReason } from '../../shared/types';
import { optionalText } from '../../shared/utils/forms';

interface ProblemModalProps<R extends string> {
  title: string;
  /** Qui lira ce message. */
  hint: string;
  reasons: readonly R[];
  labels: { reason: string; message: string; messageNeeded: string };
  /** Vrai : le message s'écrit toujours. Sinon, seulement pour « autre raison ». */
  needsMessage: boolean;
  onSend: (problem: { reason: R; message: string }) => Promise<unknown>;
  onClose: () => void;
}

/** Raison et explication : la même fenêtre pour une réclamation et pour un signalement. */
export function ProblemModal<R extends ClaimReason | ReportReason>({
  title,
  hint,
  reasons,
  labels,
  needsMessage,
  onSend,
  onClose,
}: ProblemModalProps<R>) {
  const { t } = useI18n();
  const isNeeded = (reason: string) => needsMessage || reason === 'other';
  const { register, submit, watch, formError, formState } = useApiForm(
    z
      .object({
        reason: z.string().min(1, t('validation.required')),
        message: optionalText(t, 1000),
      })
      .superRefine(({ reason, message }, context) => {
        if (isNeeded(reason) && !message)
          context.addIssue({
            code: 'custom',
            path: ['message'],
            message: t('validation.required'),
          });
      }),
    { reason: '', message: '' }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async ({ reason, message }) => {
    await onSend({ reason: reason as R, message });
    onClose();
  });

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{hint}</p>
        <SelectField
          label={labels.reason}
          options={reasons.map((value) => ({ value, label: t(`case.reason.${value}`) }))}
          error={errors.reason?.message}
          {...register('reason')}
        />
        <TextareaField
          label={isNeeded(watch('reason')) ? labels.messageNeeded : labels.message}
          error={errors.message?.message}
          {...register('message')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" variant="market" fullWidth loading={isSubmitting}>
          {t('case.send')}
        </Button>
      </form>
    </Modal>
  );
}
