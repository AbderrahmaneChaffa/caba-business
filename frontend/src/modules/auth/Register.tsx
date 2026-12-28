import { Link, useLocation } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePlatform } from '../../shared/hooks/usePlatform';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AccountForm } from './AccountForm';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { useAccountPages } from './useAccountPages';

export function Register() {
  const { t } = useI18n();
  const { data } = usePlatform();
  const { isMarket, login } = useAccountPages();
  const { state } = useLocation();
  usePageTitle('register.title');

  // Une fois la session ouverte, les gardes de routes mènent à la confirmation de l'adresse
  return (
    <>
      <AuthHeading title={t('register.title')}>
        {t(isMarket ? 'account.signUpHint' : 'register.subtitle')}
      </AuthHeading>
      {!isMarket && data?.registrations_open === false ? (
        <Alert tone="info">{t('register.closed')}</Alert>
      ) : (
        <AccountForm submitLabel={t('register.submit')} isCustomer={isMarket} />
      )}
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">
        {t('register.hasAccount')}{' '}
        <Link to={login} state={state} className={LINK_CLASS}>
          {t('login.submit')}
        </Link>
      </p>
    </>
  );
}
