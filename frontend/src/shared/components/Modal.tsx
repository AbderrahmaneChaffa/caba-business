import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Fenêtre ouverte tant que le composant est monté : son formulaire repart donc toujours à neuf. */
export function Modal({ title, onClose, children }: ModalProps) {
  const { t } = useI18n();
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 grid place-items-end overflow-y-auto bg-black/50 sm:place-items-center sm:p-6">
          <Dialog.Content
            aria-describedby={undefined}
            className="card relative z-50 w-full max-w-lg rounded-b-none p-5 shadow-modal focus:outline-none sm:rounded-xl sm:p-6"
          >
            <Dialog.Title className="pe-10 text-lg font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              aria-label={t('common.close')}
              className="absolute end-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
            <div className="mt-5">{children}</div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
