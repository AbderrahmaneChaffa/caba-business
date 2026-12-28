import type { ReactNode } from 'react';
import type { FetchStatus } from '@tanstack/react-query';
import { toApiFailure } from '../../services/api';
import { useErrorMessage } from '../hooks/useErrorMessage';
import { useI18n } from '../i18n/I18nProvider';
import { Alert } from './Alert';
import { Button } from './Button';

interface QueryViewProps<T> {
  query: {
    data: T | undefined;
    error: unknown;
    /** Échec de la dernière tentative, quand une autre est prévue. */
    failureReason?: unknown;
    isFetching: boolean;
    /** « paused » : la lecture attend le retour de la connexion. */
    fetchStatus?: FetchStatus;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
}

/** Chargement, échec avec nouvelle tentative, puis contenu. */
export function QueryView<T>({ query, children }: QueryViewProps<T>) {
  const { t } = useI18n();
  const errorMessage = useErrorMessage();

  // Une fiche supprimée entre-temps ne reste pas affichée depuis le cache
  const deleted = query.error ? toApiFailure(query.error).status === 404 : false;
  if (query.data !== undefined && !deleted) return <>{children(query.data)}</>;
  if (query.error) {
    return (
      <Alert
        tone="error"
        action={
          <Button
            size="sm"
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {t('common.retry')}
          </Button>
        }
      >
        {errorMessage(query.error)}
      </Alert>
    );
  }
  if (query.fetchStatus === 'paused') return <Alert tone="info">{t('offline.needsNetwork')}</Alert>;
  const limited = query.failureReason ? toApiFailure(query.failureReason).status === 429 : false;
  return (
    // Sans clé, React transforme ce bloc en contenu, et le navigateur le voit sauter
    <div key="loading" role="status" className="space-y-3">
      {limited ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('error.resumesSoon')}</p>
      ) : (
        <span className="sr-only">{t('common.loading')}</span>
      )}
      <div className="skeleton h-12" />
      <div className="skeleton h-12" />
      <div className="skeleton h-12" />
    </div>
  );
}
