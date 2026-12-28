import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { BellRing, Mail, MessageCircle, MessageSquare } from 'lucide-react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Button } from '../../shared/components/Button';
import { MENU_CONTENT, MENU_ITEM } from '../../shared/components/menuStyles';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { internationalPhone } from '../../shared/utils/phone';

interface ReminderMenuProps {
  customer: { name: string; phone: string | null; email: string | null };
  /** Ce que le client doit encore. */
  balance: string;
}

/**
 * Prépare une relance dans l'application de messagerie du commerçant, qui la relit et l'envoie lui-même.
 * Caba Business n'écrit jamais à un client.
 */
export function ReminderMenu({ customer, balance }: ReminderMenuProps) {
  const { t, isRTL } = useI18n();
  const { amount } = useAmounts();
  const { currentWorkspace } = useWorkspace();
  const { name, phone, email } = customer;
  const workspace = currentWorkspace?.name ?? '';
  const text = encodeURIComponent(t('reminder.text', { name, amount: amount(balance), workspace }));
  const number = phone ? internationalPhone(phone) : null;

  const ways = [
    ...(number
      ? [
          {
            label: t('reminder.whatsapp'),
            href: `https://wa.me/${number}?text=${text}`,
            icon: MessageCircle,
          },
        ]
      : []),
    // « ?&body » : la seule forme que lisent à la fois Android et iPhone
    ...(phone
      ? [
          {
            label: t('reminder.sms'),
            href: `sms:${phone.replace(/[^\d+]/g, '')}?&body=${text}`,
            icon: MessageSquare,
          },
        ]
      : []),
    ...(email
      ? [
          {
            label: t('reminder.email'),
            href: `mailto:${email}?subject=${encodeURIComponent(t('reminder.subject', { workspace }))}&body=${text}`,
            icon: Mail,
          },
        ]
      : []),
  ];
  if (ways.length === 0) return null;

  return (
    <DropdownMenu.Root dir={isRTL ? 'rtl' : 'ltr'} modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="outline" size="sm" aria-label={t('reminder.of', { name })}>
          <BellRing className="h-4 w-4" aria-hidden="true" />
          {t('reminder.open')}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={MENU_CONTENT}>
          {ways.map(({ label, href, icon: Icon }) => (
            <DropdownMenu.Item key={label} asChild className={MENU_ITEM}>
              <a href={href} target="_blank" rel="noreferrer">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </a>
            </DropdownMenu.Item>
          ))}
          <p className="max-w-56 px-3 py-2 text-xs text-neutral-600 dark:text-neutral-400">
            {t('reminder.note')}
          </p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
