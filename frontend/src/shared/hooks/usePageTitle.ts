import { useEffect } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageId } from '../i18n/messages/fr';

export function usePageTitle(id?: MessageId) {
  const { t } = useI18n();
  useEffect(() => {
    document.title = id ? `${t(id)} · Caba Business` : `Caba Business · ${t('common.tagline')}`;
  }, [id, t]);
}
