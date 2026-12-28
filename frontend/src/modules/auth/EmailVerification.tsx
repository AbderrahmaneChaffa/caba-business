import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { authApi, queryKeys, toApiFailure, retryOutage } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import LoadingScreen from '../../shared/components/LoadingScreen';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useLogout } from '../../shared/hooks/useLogout';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { homeOf, isCustomer } from '../../routes/home';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { useAccountPages } from './useAccountPages';

const RESEND_DELAY = 60;
const POLL_INTERVAL = 5_000;

/** Deux usages : ouverture du lien reçu par e-mail, ou attente de cette ouverture. */
export function EmailVerification() {
  const [params] = useSearchParams();
  const { user, isAuthenticated, isVerified, isLoading } = useAuth();
  const pages = useAccountPages();
  usePageTitle('verify.pendingTitle');

  const id = params.get('id');
  if (id) {
    const signed = new URLSearchParams(params);
    signed.delete('id');
    return <ConfirmLink id={id} query={signed.toString()} />;
  }
  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated) return <Navigate to={pages.login} replace />;
  return isVerified ? <Navigate to={homeOf(user)} replace /> : <PendingVerification />;
}

function ConfirmLink({ id, query }: { id: string; query: string }) {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const pages = useAccountPages();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();

  const { isPending, error, refetch } = useQuery({
    queryKey: ['verify-email', id, query],
    queryFn: async () => {
      await authApi.verifyEmail(id, query);
      // La session de cet onglet, s'il y en a une, doit voir le compte confirmé
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.user() });
      return true;
    },
    staleTime: Infinity,
    retry: retryOutage,
  });

  if (isPending) {
    return (
      <div role="status">
        <AuthHeading title={t('verify.checking')} />
      </div>
    );
  }

  if (error) {
    const { status } = toApiFailure(error);
    // Une panne n'invalide pas le lien : on propose de réessayer au lieu d'en demander un autre
    if (status === 0 || status === 429 || status >= 500) {
      return (
        <Alert
          tone="error"
          action={
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      );
    }
    return (
      <>
        <AuthHeading title={t('verify.failedTitle')}>{t('verify.failedText')}</AuthHeading>
        <Button asChild variant={pages.button} size="lg">
          <Link to={isAuthenticated ? pages.verify : pages.login}>
            {t(isAuthenticated ? 'verify.resend' : 'login.submit')}
          </Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeading title={t('verify.successTitle')}>{t('verify.successText')}</AuthHeading>
      <Button asChild variant={pages.button} size="lg">
        <Link to={isAuthenticated ? homeOf(user) : pages.login}>
          {t(
            !isAuthenticated
              ? 'login.submit'
              : isCustomer(user)
                ? 'account.title'
                : 'verify.openDashboard'
          )}
        </Link>
      </Button>
    </>
  );
}

function PendingVerification() {
  const { t } = useI18n();
  const { user } = useAuth();
  const pages = useAccountPages();
  const { leaving, leave } = useLogout();
  const errorMessage = useErrorMessage();
  const [sending, setSending] = useState(false);
  const [wait, setWait] = useState(0);

  // Le lien s'ouvre souvent dans un autre onglet ou sur le téléphone : le compte est relu
  // régulièrement tant que cette page est visible.
  useQuery({
    queryKey: queryKeys.auth.user(),
    queryFn: authApi.me,
    refetchInterval: POLL_INTERVAL,
  });

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendVerification();
      toast.success(t('verify.resent'));
      setWait(RESEND_DELAY);
    } catch (error) {
      toast.error(errorMessage(error));
      setWait(toApiFailure(error).retryAfter ?? 0);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <AuthHeading title={t('verify.pendingTitle')}>
        {t('verify.pendingText', { email: user?.email ?? '' })}
      </AuthHeading>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('verify.pendingHint')}</p>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t('verify.spam')}</p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button
          variant={pages.button}
          onClick={() => void resend()}
          loading={sending}
          disabled={wait > 0}
        >
          {wait > 0 ? t('verify.resendIn', { seconds: wait }) : t('verify.resend')}
        </Button>
        <button
          type="button"
          onClick={() => void leave()}
          disabled={leaving}
          className={`${LINK_CLASS} py-2 text-sm`}
        >
          {t('user.logout')}
        </button>
      </div>
    </>
  );
}
