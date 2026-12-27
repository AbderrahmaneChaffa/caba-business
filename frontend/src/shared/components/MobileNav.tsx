import { useState, type ComponentType } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

export type SidebarComponent = ComponentType<{ onNavigate?: () => void }>;

/** Bouton et tiroir de navigation, sous le point de rupture « lg ». */
export function MobileNav({ sidebar: Sidebar }: { sidebar: SidebarComponent }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={t('nav.openMenu')}
        className="-ms-2 inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 start-0 z-50 w-72 max-w-[85vw] shadow-modal focus:outline-none lg:hidden"
        >
          <Dialog.Title className="sr-only">{t('nav.main')}</Dialog.Title>
          <Sidebar onNavigate={() => setOpen(false)} />
          <Dialog.Close
            aria-label={t('common.close')}
            className="absolute end-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
