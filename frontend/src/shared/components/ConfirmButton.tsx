import { useState, type ReactNode } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';

interface ConfirmButtonProps {
  /** Bouton qui ouvre la question. */
  trigger: ReactNode;
  question: string;
  /** Conséquence à connaître avant de confirmer. */
  consequence: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => Promise<unknown>;
  /** Autre que « destructive » quand l'action accorde au lieu de retirer. */
  variant?: 'destructive' | 'primary' | 'market';
}

/** Action qui demande une confirmation. */
export function ConfirmButton({
  trigger,
  question,
  consequence,
  confirmLabel,
  cancelLabel,
  onConfirm,
  variant = 'destructive',
}: ConfirmButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    await onConfirm();
    setBusy(false);
    setOpen(false);
  };

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <AlertDialog.Content className="card fixed inset-x-4 top-1/3 z-50 mx-auto max-w-md p-5 shadow-modal focus:outline-none sm:p-6">
          <AlertDialog.Title className="break-words text-lg font-semibold">
            {question}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            {consequence}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" disabled={busy}>
                {cancelLabel ?? t('common.cancel')}
              </Button>
            </AlertDialog.Cancel>
            <Button variant={variant} loading={busy} onClick={() => void confirm()}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
