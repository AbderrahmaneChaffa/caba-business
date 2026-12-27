import { Link } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePlatform } from '../../shared/hooks/usePlatform';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AccountForm } from './AccountForm';
import { AuthHeading, LINK_CLASS } from './AuthHeading';

export function Register() {
  const { t } = useI18n();
  const { data } = usePlatform();
  usePageTitle('register.title');

  // Une fois la session ouverte, les gardes de routes mènent à la confirmation de l'adresse
  return (
    <>
      <AuthHeading title={t('register.title')}>{t('register.subtitle')}</AuthHeading>
      {data?.registrations_open === false ? (
        <Alert tone="info">{t('register.closed')}</Alert>
      ) : (
        <AccountForm submitLabel={t('register.submit')} />
      )}
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">
        {t('register.hasAccount')}{' '}
        <Link to="/login" className={LINK_CLASS}>
          {t('login.submit')}
        </Link>
      </p>
    </>
  );
}
