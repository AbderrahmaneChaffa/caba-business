import { Loader2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { Logo } from './Logo';

export default function LoadingScreen() {
  const { t } = useI18n();
  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-50 dark:bg-neutral-950"
    >
      <Logo />
      <Loader2
        className="h-6 w-6 animate-spin text-teal-600 dark:text-teal-400"
        aria-hidden="true"
      />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}
