import { toApiFailure } from '../../services/api';
import { useErrorMessage } from '../hooks/useErrorMessage';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

interface ServerUnreachableProps {
  error: unknown;
  onRetry: () => unknown;
}

/** La session n'a pas pu être relue : panne, coupure, ou trop de requêtes en une minute. */
export function ServerUnreachable({ error, onRetry }: ServerUnreachableProps) {
  const { t } = useI18n();
  const message = useErrorMessage();
  const limited = toApiFailure(error).status === 429;
  return (
    <StatusPage
      title={t(limited ? 'error.rateLimitedTitle' : 'error.unreachableTitle')}
      actions={<Button onClick={() => onRetry()}>{t('common.retry')}</Button>}
    >
      <p>{message(error)}</p>
    </StatusPage>
  );
}
