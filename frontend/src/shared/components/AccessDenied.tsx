import { Link } from 'react-router-dom';
import { Button } from './Button';
import { Lock, Home, User, RotateCcw } from 'lucide-react';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';

export function AccessDenied() {
  const { user } = useAuth();
  const { currentWorkspace, switchWorkspace } = useWorkspace();

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-loss-100 dark:bg-loss-900/30 mb-4">
            <Lock className="h-10 w-10 text-loss-500" />
          </div>
        </div>

        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mb-2">
          Accès refusé
        </h1>

        <p className="text-neutral-500 dark:text-neutral-400 mb-6">
          Vous n'avez pas les permissions nécessaires pour accéder à cette page.
        </p>

        {currentWorkspace && (
          <div className="mb-6 p-4 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Espace actuel : <span className="font-medium">{currentWorkspace.name}</span>
            </p>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Votre rôle ne permet pas d'accéder à cette fonctionnalité.
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button onClick={() => window.history.back()}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Retour
          </Button>
          <Button variant="outline" asChild>
            <Link to="/dashboard">
              <Home className="mr-2 h-4 w-4" />
              Tableau de bord
            </Link>
          </Button>
        </div>

        {currentWorkspace && workspaces.length > 1 && (
          <div className="mt-8 pt-8 border-t border-neutral-200 dark:border-neutral-700">
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
              Changer d'espace de travail :
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {workspaces.map((workspace) => (
                workspace.id !== currentWorkspace?.id && (
                  <button
                    key={workspace.id}
                    onClick={() => switchWorkspace(workspace.id)}
                    className="px-3 py-1.5 text-sm font-medium text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/30 rounded-lg transition-colors"
                  >
                    {workspace.name}
                  </button>
                )
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 text-center">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Besoin d'aide ?{' '}
            <a href="/settings" className="text-teal-600 dark:text-teal-400 hover:underline font-medium">
              Contactez l'administrateur
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}