import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { invitationApi, queryKeys, retryOutage, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import LoadingScreen from '../../shared/components/LoadingScreen';
import { ServerUnreachable } from '../../shared/components/ServerUnreachable';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useLogout } from '../../shared/hooks/useLogout';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PublicInvitation } from '../../shared/types';
import { AccountForm } from './AccountForm';
import { AuthHeading } from './AuthHeading';

/** Lien reçu par une personne invitée, avec ou sans compte, connectée ou non. */
export function Invitation() {
  const { t } = useI18n();
  const { token = '' } = useParams();
  const { isLoading } = useAuth();
  const roles = useRoleNames();
  usePageTitle('invite.join');

  const { data, error, refetch } = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => invitationApi.show(token),
    staleTime: Infinity,
    retry: retryOutage,
  });

  if (isLoading || (!data && !error)) return <LoadingScreen />;
  if (!data) {
    const { status } = toApiFailure(error);
    // Une panne n'annule pas l'invitation
    if (status === 0 || status === 429 || status >= 500)
      return <ServerUnreachable error={error} onRetry={refetch} />;
    return (
      <>
        <AuthHeading title={t('invite.invalidTitle')}>{t('invite.invalidText')}</AuthHeading>
        <Button asChild size="lg" variant="outline">
          <Link to="/">{t('common.backToHome')}</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeading title={t('invite.title', { workspace: data.workspace })}>
        {t('invite.text', { name: data.invited_by, label: roles.name(data.role) })}
      </AuthHeading>
      <Answer token={token} invitation={data} />
    </>
  );
}

function Answer({ token, invitation }: { token: string; invitation: PublicInvitation }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { switchWorkspace } = useWorkspace();
  const { leaving, leave } = useLogout();
  const errorMessage = useErrorMessage();
  const [joining, setJoining] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { email, workspace, has_account } = invitation;

  const enter = () => {
    navigate('/dashboard');
    toast.success(t('invite.joined', { workspace }));
  };
  const join = async () => {
    setJoining(true);
    setFailure(null);
    try {
      const workspaceId = await invitationApi.accept(token);
      // L'invitation confirme aussi l'adresse du compte, et la liste des espaces a changé
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.user() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all() });
      switchWorkspace(workspaceId);
      enter();
    } catch (error) {
      setFailure(errorMessage(error));
      setJoining(false);
    }
  };

  if (user && user.email.toLowerCase() === email.toLowerCase()) {
    return (
      <div className="space-y-5">
        {failure && <Alert tone="error">{failure}</Alert>}
        <Button size="lg" fullWidth loading={joining} onClick={() => void join()}>
          {t('invite.join')}
        </Button>
      </div>
    );
  }
  if (user) {
    return (
      <div className="space-y-5">
        <Alert tone="info">{t('invite.otherAccount', { email })}</Alert>
        <Button size="lg" fullWidth loading={leaving} onClick={() => void leave()}>
          {t('user.logout')}
        </Button>
      </div>
    );
  }
  if (has_account) {
    return (
      <div className="space-y-5">
        <p>{t('invite.loginFirst', { email })}</p>
        <Button asChild size="lg" fullWidth>
          <Link to="/login" state={{ from: `/invite/${token}` }}>
            {t('login.submit')}
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <p className="mb-5">{t('invite.create')}</p>
      <AccountForm invitation={{ token, email }} submitLabel={t('invite.submit')} onDone={enter} />
    </>
  );
}
