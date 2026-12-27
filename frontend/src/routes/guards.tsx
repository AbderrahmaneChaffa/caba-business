import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../services/auth/AuthContext';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import LoadingScreen from '../shared/components/LoadingScreen';
import { Alert } from '../shared/components/Alert';
import { ServerUnreachable } from '../shared/components/ServerUnreachable';
import { usePermissions } from '../shared/hooks/usePermissions';
import { useI18n } from '../shared/i18n/I18nProvider';
import { OPEN_MODULES } from '../shared/navigation';

/**
 * Ces gardes n'organisent que la navigation. La protection des données est assurée par l'API.
 */
export function RequireAuth() {
  const { isAuthenticated, isLoading, error, refresh } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (error) return <ServerUnreachable error={error} onRetry={refresh} />;
  if (!isAuthenticated)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function RequireVerified() {
  const { isVerified } = useAuth();
  return isVerified ? <Outlet /> : <Navigate to="/verify-email" replace />;
}

export function RequireWorkspace() {
  const { currentWorkspace, isLoading, error, retry } = useWorkspace();

  if (isLoading) return <LoadingScreen />;
  if (error) return <ServerUnreachable error={error} onRetry={retry} />;
  return currentWorkspace ? <Outlet /> : <Navigate to="/workspace/select" replace />;
}

/** Module ouvert depuis une adresse directe sans la permission de le consulter. */
export function RequireModule({ href }: { href: string }) {
  const { t } = useI18n();
  const can = usePermissions();
  const permissions = OPEN_MODULES.find((module) => module.href === href)?.permissions;

  return !permissions || can(...permissions) ? (
    <Outlet />
  ) : (
    <Alert tone="warning">{t('error.accessDenied')}</Alert>
  );
}

/** Connexion et inscription : inutiles quand une session est ouverte. */
export function GuestOnly() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  if (isLoading) return <LoadingScreen />;
  return isAuthenticated ? <Navigate to={from ?? '/dashboard'} replace /> : <Outlet />;
}
