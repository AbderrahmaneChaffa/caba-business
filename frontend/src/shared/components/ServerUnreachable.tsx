import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

export function ServerUnreachable({ onRetry }: { onRetry: () => unknown }) {
  const { t } = useI18n();
  return (
    <StatusPage
      title={t('error.unreachableTitle')}
      actions={<Button onClick={() => onRetry()}>{t('common.retry')}</Button>}
    >
      <p>{t('error.network')}</p>
    </StatusPage>
  );
}
