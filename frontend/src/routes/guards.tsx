import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { TwoFactorGate } from '../modules/auth/TwoFactorGate';
import { useAuth } from '../services/auth/AuthContext';
import { useAuthStore } from '../store/authStore';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import LoadingScreen from '../shared/components/LoadingScreen';
import { AccessDenied } from '../shared/components/AccessDenied';
import { Alert } from '../shared/components/Alert';
import { ServerUnreachable } from '../shared/components/ServerUnreachable';
import { usePermissions } from '../shared/hooks/usePermissions';
import { useI18n } from '../shared/i18n/I18nProvider';
import { OPEN_MODULES } from '../shared/navigation';
import { homeOf } from './home';

/**
 * Ces gardes n'organisent que la navigation. La protection des données est assurée par l'API.
 */
export function RequireAuth() {
  const { isAuthenticated, isLoading, error, refresh } = useAuth();
  const { pathname, search } = useLocation();
  const leftByChoice = useAuthStore((state) => state.leftByChoice);

  if (isLoading) return <LoadingScreen />;
  if (error) return <ServerUnreachable error={error} onRetry={refresh} />;
  if (!isAuthenticated)
    return (
      <Navigate to="/login" replace state={leftByChoice ? null : { from: pathname + search }} />
    );
  return <Outlet />;
}

export function RequireVerified() {
  const { isVerified } = useAuth();
  return isVerified ? <Outlet /> : <Navigate to="/verify-email" replace />;
}

export function RequireWorkspace() {
  const { user } = useAuth();
  const { currentWorkspace, workspaces, isLoading, error, retry } = useWorkspace();

  if (isLoading) return <LoadingScreen />;
  if (error) return <ServerUnreachable error={error} onRetry={retry} />;
  if (currentWorkspace) return <Outlet />;
  // Un SuperAdmin n'appartient à aucun espace : lui en proposer un n'aurait pas de sens
  const target = user?.is_super_admin && workspaces.length === 0 ? '/admin' : '/workspace/select';
  return <Navigate to={target} replace />;
}

/** Administration de la plateforme. Sans double authentification, elle propose de l'activer. */
export function RequireSuperAdmin() {
  const { user } = useAuth();
  if (!user?.is_super_admin) return <AccessDenied />;
  return user.two_factor_enabled ? <Outlet /> : <TwoFactorGate />;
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
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  if (isLoading) return <LoadingScreen />;
  return isAuthenticated ? <Navigate to={from ?? homeOf(user)} replace /> : <Outlet />;
}
