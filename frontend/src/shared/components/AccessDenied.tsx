import { Link } from 'react-router-dom';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

export function AccessDenied() {
  const { t } = useI18n();
  const { currentWorkspace, workspaces } = useWorkspace();
  return (
    <StatusPage
      title={t('error.accessDenied')}
      actions={
        <>
          <Button asChild>
            <Link to="/dashboard">{t('common.backToDashboard')}</Link>
          </Button>
          {workspaces.length > 1 && (
            <Button asChild variant="outline">
              <Link to="/workspace/select">{t('workspace.selectTitle')}</Link>
            </Button>
          )}
        </>
      }
    >
      {currentWorkspace && (
        <p>
          {t('workspace.current')} : {currentWorkspace.name}
        </p>
      )}
    </StatusPage>
  );
}
