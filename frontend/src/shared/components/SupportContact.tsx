import { usePlatform } from '../hooks/usePlatform';
import { useI18n } from '../i18n/I18nProvider';

/** Comment joindre le support. N'affiche rien tant que l'administration n'a rien renseigné. */
export function SupportContact({ className }: { className?: string }) {
  const { t } = useI18n();
  const { data } = usePlatform();
  const contacts = [
    data?.support_email && { href: `mailto:${data.support_email}`, text: data.support_email },
    data?.support_phone && {
      href: `tel:${data.support_phone.replace(/\s/g, '')}`,
      text: data.support_phone,
    },
  ].filter((contact) => contact !== null && contact !== undefined && contact !== '');
  if (contacts.length === 0) return null;

  return (
    <p className={className}>
      {t('support.contact')}
      {contacts.map(({ href, text }) => (
        <a key={href} href={href} dir="ltr" className="block w-fit break-all py-1 underline">
          {text}
        </a>
      ))}
    </p>
  );
}
