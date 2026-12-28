import { useEffect } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageId } from '../i18n/messages/fr';

export function usePageTitle(id?: MessageId) {
  const { t } = useI18n();
  useEffect(() => {
    // Les pages de compte servent aussi à Caba Market
    const app = window.location.pathname.startsWith('/market') ? 'Caba Market' : 'Caba Business';
    document.title = id ? `${t(id)} · ${app}` : `${app} · ${t('common.tagline')}`;
  }, [id, t]);
}
