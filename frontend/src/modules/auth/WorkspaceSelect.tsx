import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Building2, Plus, CheckCircle2, ArrowRight } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';

export function WorkspaceSelect() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { workspaces, currentWorkspace, isLoading: workspaceLoading, fetchWorkspaces, switchWorkspace } = useWorkspace();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      fetchWorkspaces().catch(() => {
        setError('Impossible de charger les espaces de travail');
      });
    }
  }, [isAuthenticated, fetchWorkspaces]);

  const handleSwitch = async (workspaceId: string) => {
    try {
      await switchWorkspace(workspaceId);
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Impossible de changer d\'espace de travail');
    }
  };

  const handleCreateWorkspace = () => {
    navigate('/settings/workspaces/new');
  };

  if (authLoading || workspaceLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-6 bg-teal-100 dark:bg-teal-900/30 rounded-full flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-teal-600 dark:text-teal-400 animate-spin" />
          </div>
          <h1 className="text-xl font-medium text-neutral-900 dark:text-neutral-50">
            Chargement des espaces de travail...
          </h1>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
        <div className="w-full max-w-md text-center">
          <p className="text-neutral-600 dark:text-neutral-400">Vous devez être connecté.</p>
          <Link to="/login" className="mt-4 inline-block font-medium text-teal-600 hover:text-teal-500">
            Se connecter
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4 py-12">
      <div className="w-full max-w-2xl">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500 flex items-center justify-center">
              <svg className="h-6 w-6 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
            <span className="text-xl font-bold text-neutral-900 dark:text-neutral-50">Caba Business</span>
          </Link>
          <p className="text-neutral-500 dark:text-neutral-400 mt-2">Sélectionnez votre espace de travail</p>
        </div>

        {error && (
          <div className="mb-6 bg-loss-50 border border-loss-200 text-loss-700 px-4 py-3 rounded-lg text-sm" role="alert">
            {error}
          </div>
        )}

        {/* Workspaces Grid */}
        <div className="grid gap-4">
          {workspaces.length === 0 ? (
            <div className="card card-hover p-8 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-teal-100 dark:bg-teal-900/30 rounded-full flex items-center justify-center">
                <Plus className="h-8 w-8 text-teal-600 dark:text-teal-400" />
              </div>
              <h3 className="text-lg font-medium text-neutral-900 dark:text-neutral-50 mb-2">
                Aucun espace de travail
              </h3>
              <p className="text-neutral-500 dark:text-neutral-400 mb-4">
                Vous n'avez pas encore d'espace de travail. Créez-en un pour commencer.
              </p>
              <Button variant="primary" size="lg" onClick={handleCreateWorkspace}>
                <Plus className="h-4 w-4 mr-2" />
                Créer mon premier espace
              </Button>
            </div>
          ) : (
            <>
              {workspaces.map((workspace) => (
                <Link
                  key={workspace.id}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSwitch(workspace.id);
                  }}
                  className="card card-hover flex items-center gap-4 p-4 group"
                >
                  <div className="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0">
                    <Building2 className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-neutral-900 dark:text-neutral-50 truncate">
                      {workspace.name}
                    </h3>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
                      {workspace.slug} • {workspace.status === 'trial' ? 'Essai' : workspace.status}
                    </p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-neutral-300 dark:text-neutral-600 group-hover:text-teal-500 transition-colors" />
                </Link>
              ))}
            </>
          )}
          </div>

        {/* Create new workspace */}
        <div className="mt-6 text-center">
          <Button variant="outline" size="lg" onClick={handleCreateWorkspace}>
            <Plus className="h-4 w-4 mr-2" />
            Créer un nouvel espace de travail
          </Button>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-neutral-400 dark:text-neutral-500 mt-6">
          © 2024 Caba Business. Tous droits réservés.
        </p>
      </div>
    </div>
  );
}