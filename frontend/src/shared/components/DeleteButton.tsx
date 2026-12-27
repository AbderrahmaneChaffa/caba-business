import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';

interface DeleteButtonProps {
  /** Nom de l'élément, repris dans la question. */
  name: string;
  /** Conséquence à connaître avant de confirmer. */
  consequence?: string;
  onDelete: () => Promise<unknown>;
  /** Icône seule, dans une liste. */
  compact?: boolean;
}

/** Suppression toujours confirmée. */
export function DeleteButton({ name, consequence, onDelete, compact = false }: DeleteButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    setDeleting(true);
    await onDelete();
    setDeleting(false);
    setOpen(false);
  };

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialog.Trigger asChild>
        {compact ? (
          <Button variant="ghost" size="icon" aria-label={t('common.deleteItem', { name })}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="outline">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t('common.delete')}
          </Button>
        )}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <AlertDialog.Content className="card fixed inset-x-4 top-1/3 z-50 mx-auto max-w-md p-5 shadow-modal focus:outline-none sm:p-6">
          <AlertDialog.Title className="break-words text-lg font-semibold">
            {t('common.deleteQuestion', { name })}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            {consequence ?? t('common.deleteFinal')}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" disabled={deleting}>
                {t('common.cancel')}
              </Button>
            </AlertDialog.Cancel>
            <Button variant="destructive" loading={deleting} onClick={() => void confirm()}>
              {t('common.delete')}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
