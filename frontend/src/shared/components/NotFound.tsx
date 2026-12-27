import { Link } from 'react-router-dom';
import { useAuth } from '../../services/auth/AuthContext';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

export function NotFound() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  return (
    <StatusPage
      title={t('notFound.title')}
      actions={
        <Button asChild>
          <Link to={isAuthenticated ? '/dashboard' : '/'}>
            {t(isAuthenticated ? 'common.backToDashboard' : 'common.backToHome')}
          </Link>
        </Button>
      }
    >
      <p>{t('notFound.text')}</p>
    </StatusPage>
  );
}
