import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../services/auth/AuthContext';
import { useWorkspace } from '../services/workspace/WorkspaceContext';
import LoadingScreen from '../shared/components/LoadingScreen';
import { ServerUnreachable } from '../shared/components/ServerUnreachable';

/**
 * Ces gardes n'organisent que la navigation. La protection des données est assurée par l'API.
 */
export function RequireAuth() {
  const { isAuthenticated, isLoading, isError, refresh } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (isError) return <ServerUnreachable onRetry={refresh} />;
  if (!isAuthenticated)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function RequireVerified() {
  const { isVerified } = useAuth();
  return isVerified ? <Outlet /> : <Navigate to="/verify-email" replace />;
}

export function RequireWorkspace() {
  const { currentWorkspace, isLoading, isError, retry } = useWorkspace();

  if (isLoading) return <LoadingScreen />;
  if (isError) return <ServerUnreachable onRetry={retry} />;
  return currentWorkspace ? <Outlet /> : <Navigate to="/workspace/select" replace />;
}

/** Connexion et inscription : inutiles quand une session est ouverte. */
export function GuestOnly() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  if (isLoading) return <LoadingScreen />;
  return isAuthenticated ? <Navigate to={from ?? '/dashboard'} replace /> : <Outlet />;
}
