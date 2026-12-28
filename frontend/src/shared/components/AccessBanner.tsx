import { Link, useLocation } from 'react-router-dom';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';
import { Alert } from './Alert';
import { Button } from './Button';

/** Lecture seule, ou derniers jours pour régler. Visible sur toutes les pages : elle explique les boutons absents. */
export function AccessBanner() {
  const { t, formatDate } = useI18n();
  const { currentWorkspace } = useWorkspace();
  const canPay = usePermissions()('manage_subscription');
  const isHere = useLocation().pathname === '/subscriptions';
  if (!currentWorkspace) return null;
  const { access, status, grace_ends_at } = currentWorkspace;

  const message =
    access === 'read_only'
      ? t(status === 'trial' ? 'access.trialEnded' : 'access.unpaid')
      : grace_ends_at
        ? t('access.grace', { date: formatDate(grace_ends_at, { dateStyle: 'long' }) })
        : null;
  if (!message) return null;

  return (
    <Alert
      tone="warning"
      className="mb-6"
      action={
        canPay &&
        !isHere && (
          <Button asChild size="sm" variant="outline">
            <Link to="/subscriptions">{t('access.choose')}</Link>
          </Button>
        )
      }
    >
      {message} {!canPay && t('access.askOwner')}
    </Alert>
  );
}
