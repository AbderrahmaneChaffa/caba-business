import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { clsx } from 'clsx';
import { Check, Globe } from 'lucide-react';
import { isLocale, LOCALES } from '../i18n/catalog';
import { useI18n } from '../i18n/I18nProvider';
import { MENU_CONTENT, MENU_ITEM } from './menuStyles';

export function LanguageSwitcher({
  inverted = false,
  compact = false,
}: {
  inverted?: boolean;
  /** Sur un petit téléphone, le code de la langue laisse sa place : le globe suffit. */
  compact?: boolean;
}) {
  const { locale, setLocale, t, isRTL } = useI18n();
  const current = LOCALES.find(({ code }) => code === locale);

  return (
    <DropdownMenu.Root dir={isRTL ? 'rtl' : 'ltr'} modal={false}>
      <DropdownMenu.Trigger
        aria-label={`${t('common.language')} : ${current?.name}`}
        className={clsx(
          'inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors',
          inverted
            ? 'text-navy-100 hover:bg-white/10'
            : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
        )}
      >
        <Globe className="h-4 w-4" aria-hidden="true" />
        <span className={clsx('uppercase', compact && 'sr-only min-[420px]:not-sr-only')}>
          {locale}
        </span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={MENU_CONTENT}>
          <DropdownMenu.RadioGroup
            value={locale}
            onValueChange={(value) => isLocale(value) && setLocale(value)}
          >
            {LOCALES.map(({ code, name }) => (
              <DropdownMenu.RadioItem key={code} value={code} lang={code} className={MENU_ITEM}>
                <span className="flex-1">{name}</span>
                <DropdownMenu.ItemIndicator>
                  <Check className="h-4 w-4" aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
