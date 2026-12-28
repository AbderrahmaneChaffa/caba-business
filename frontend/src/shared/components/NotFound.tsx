import { Link } from 'react-router-dom';
import { homeOf, isCustomer } from '../../routes/home';
import { useAuth } from '../../services/auth/AuthContext';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

export function NotFound() {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  return (
    <StatusPage
      title={t('notFound.title')}
      actions={
        <Button asChild>
          <Link to={isAuthenticated ? homeOf(user) : '/'}>
            {t(
              !isAuthenticated
                ? 'common.backToHome'
                : isCustomer(user)
                  ? 'account.title'
                  : 'common.backToDashboard'
            )}
          </Link>
        </Button>
      }
    >
      <p>{t('notFound.text')}</p>
    </StatusPage>
  );
}
