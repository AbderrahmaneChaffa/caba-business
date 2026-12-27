import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageId } from '../i18n/messages/fr';
import { Alert } from './Alert';
import { Button } from './Button';

interface ComingSoonProps {
  title: MessageId;
  description: string;
  icon: ReactNode;
  features: string[];
}

/** Page des modules non développés. Elle ne propose aucune action qui ferait croire le contraire. */
export function ComingSoon({ title, description, icon, features }: ComingSoonProps) {
  const { t, locale } = useI18n();
  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-teal-700 dark:text-teal-400" aria-hidden="true">
          {icon}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{t(title)}</h1>
        <span className="badge-warning">{t('common.soon')}</span>
      </div>

      <Alert tone="info" className="mt-6">
        {t('module.notice')}
      </Alert>

      {/* Le descriptif de chaque module n'existe qu'en français pour l'instant */}
      {locale === 'fr' && (
        <>
          <p className="mt-6 text-neutral-600 dark:text-neutral-400">{description}</p>
          <h2 className="mt-8 font-semibold">{t('module.planned')}</h2>
          <ul className="mt-3 list-disc space-y-2 ps-5 text-neutral-600 marker:text-neutral-400 dark:text-neutral-400">
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </>
      )}

      <Button asChild variant="outline" className="mt-8">
        <Link to="/dashboard">{t('common.backToDashboard')}</Link>
      </Button>
    </div>
  );
}
