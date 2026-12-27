import { z } from 'zod';
import { useApiForm } from '../hooks/useApiForm';
import { useI18n } from '../i18n/I18nProvider';
import { requiredText } from '../utils/forms';
import { Alert } from './Alert';
import { Button } from './Button';
import { Field } from './Field';
import { Modal } from './Modal';

interface ReasonModalProps {
  title: string;
  /** Ce que l'annulation change, et ce qu'elle garde. */
  hint: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<unknown>;
  onClose: () => void;
  /** « primary » quand l'action rend quelque chose au lieu de le retirer. */
  variant?: 'destructive' | 'primary';
  minLength?: number;
}

/** Annulation dont le motif reste dans l'historique. */
export function ReasonModal({
  title,
  hint,
  confirmLabel,
  onConfirm,
  onClose,
  variant = 'destructive',
  minLength = 1,
}: ReasonModalProps) {
  const { t } = useI18n();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      reason: requiredText(t, 500).refine(
        (text) => text.length >= minLength,
        t('validation.minLength', { count: minLength })
      ),
    }),
    { reason: '' }
  );
  const onSubmit = submit(async ({ reason }) => {
    await onConfirm(reason);
    onClose();
  });

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{hint}</p>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('common.reason')}
          error={formState.errors.reason?.message}
          {...register('reason')}
        />
        <Button type="submit" variant={variant} fullWidth loading={formState.isSubmitting}>
          {confirmLabel}
        </Button>
      </form>
    </Modal>
  );
}
