import { useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import { clsx } from 'clsx';
import { X } from 'lucide-react';
import { useIsPhone } from '../../hooks/useMediaQuery';
import { useI18n } from '../../i18n/I18nProvider';
import { PANEL } from './styles';

interface PopupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nom du champ : titre du panneau sur téléphone. */
  title: string;
  /** Bouton qui ouvre le panneau. */
  trigger?: ReactElement;
  /** À la place du bouton : élément auquel s'aligner, qui ouvre le panneau lui-même. */
  anchor?: ReactElement;
  /** Donne le focus à l'ouverture. Sur téléphone il reste au panneau : le clavier cacherait la liste. */
  focusOnOpen?: () => void;
  /** Rend le focus à la fermeture, quand le panneau n'a pas de bouton à lui. */
  returnFocus?: () => void;
  className?: string | undefined;
  children: ReactNode;
}

/** Hauteur cachée par le clavier du téléphone, qui recouvre le bas de l'écran sans le réduire. */
function useKeyboardHeight() {
  return useSyncExternalStore(
    (onChange) => {
      window.visualViewport?.addEventListener('resize', onChange);
      return () => window.visualViewport?.removeEventListener('resize', onChange);
    },
    () =>
      Math.max(
        0,
        Math.round(window.innerHeight - (window.visualViewport?.height ?? window.innerHeight))
      )
  );
}

/**
 * Panneau d'un champ : sous le champ sur un grand écran, en bas de l'écran sur un téléphone, où une liste
 * accrochée au champ serait trop petite et cachée par le clavier.
 *
 * Toujours « modal » : dans une fenêtre, une liste qui ne l'est pas ne défile pas.
 */
export function Popup({
  open,
  onOpenChange,
  title,
  trigger,
  anchor,
  focusOnOpen,
  returnFocus,
  className,
  children,
}: PopupProps) {
  const { t } = useI18n();
  const isPhone = useIsPhone();
  const keyboard = useKeyboardHeight();
  const onCloseAutoFocus = (event: Event) => {
    if (!returnFocus) return;
    event.preventDefault();
    returnFocus();
  };

  if (isPhone)
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : anchor}
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content
            aria-describedby={undefined}
            onCloseAutoFocus={onCloseAutoFocus}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            style={{ bottom: keyboard, maxHeight: `calc(85dvh - ${keyboard}px)` }}
            className={clsx(
              PANEL,
              'fixed inset-x-0 flex flex-col rounded-b-none pb-[env(safe-area-inset-bottom)] outline-none'
            )}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 py-2 pe-2 ps-4 dark:border-neutral-700">
              <Dialog.Title className="min-w-0 truncate font-semibold">{title}</Dialog.Title>
              <Dialog.Close
                aria-label={t('common.close')}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );

  return (
    <Popover.Root modal open={open} onOpenChange={onOpenChange}>
      {trigger ? (
        <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      ) : (
        <Popover.Anchor asChild>{anchor}</Popover.Anchor>
      )}
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          aria-label={title}
          onCloseAutoFocus={onCloseAutoFocus}
          onOpenAutoFocus={(event) => {
            if (!focusOnOpen) return;
            event.preventDefault();
            focusOnOpen();
          }}
          className={clsx(PANEL, 'max-w-[calc(100vw-1rem)] outline-none', className)}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
