import { Link } from 'react-router-dom';
import { Button } from './Button';
import { Home, Search, RotateCcw } from 'lucide-react';

export function NotFound() {
  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-8">
          <h1 className="text-9xl font-bold text-teal-100 dark:text-teal-900/30 leading-none">404</h1>
        </div>

        <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mb-4">
          Page introuvable
        </h2>

        <p className="text-neutral-500 dark:text-neutral-400 mb-8">
          La page que vous recherchez n'existe pas ou a été déplacée.
        </p>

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

        <div className="mt-8 pt-8 border-t border-neutral-200 dark:border-neutral-700">
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
            Ou essayez de rechercher :
          </p>
          <div className="relative max-w-xs mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <input
              type="search"
              placeholder="Rechercher..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}