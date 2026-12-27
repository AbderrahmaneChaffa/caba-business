import { Link } from 'react-router-dom';
import { Tool, AlertTriangle, Clock } from 'lucide-react';

interface ComingSoonProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  backTo?: string;
  features?: string[];
}

export function ComingSoon({
  title,
  description,
  icon,
  backTo = '/dashboard',
  features = [],
}: ComingSoonProps) {
  return (
    <div className="min-h-[calc(100vh-200px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl text-center">
        <div className="w-20 h-20 mx-auto mb-6 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center">
          {icon || (
            <Tool className="h-10 w-10 text-amber-600 dark:text-amber-400" />
          )}
        </div>

        <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-50 mb-3">
          {title}
        </h1>

        <p className="text-lg text-neutral-600 dark:text-neutral-400 mb-6">
          {description}
        </p>

        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-6 mb-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-left">
              <p className="font-medium text-amber-800 dark:text-amber-200 mb-2">
                Module en développement
              </p>
              <p className="text-amber-700 dark:text-amber-300 text-sm">
                Cette fonctionnalité n'est pas encore disponible. Elle est planifiée pour une future version.
              </p>
            </div>
          </div>
        </div>

        {features.length > 0 && (
          <div className="mb-6 text-left">
            <h3 className="font-medium text-neutral-900 dark:text-neutral-50 mb-3">
              Fonctionnalités prévues :
            </h3>
            <ul className="space-y-2">
              {features.map((feature, index) => (
                <li key={index} className="flex items-center gap-3 text-neutral-600 dark:text-neutral-400">
                  <Clock className="h-4 w-4 text-amber-500 flex-shrink-0" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <Link
          to={backTo}
          className="inline-flex items-center gap-2 px-6 py-3 bg-teal-500 text-white rounded-lg font-medium hover:bg-teal-600 transition-colors"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Retour au tableau de bord
        </Link>
      </div>
    </div>
  );
}