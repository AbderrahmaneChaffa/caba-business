import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { platformApi, queryKeys } from '../../services/api';
import { useI18n } from '../i18n/I18nProvider';
import { Alert } from './Alert';

const STORAGE_KEY = 'caba-announcements';
const readDismissed = (): string[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.map(String) : [];
  } catch {
    return [];
  }
};

/** Annonces de la plateforme. Masquées une à une sur cet appareil ; une annonce corrigée revient. */
export function Announcements() {
  const { t, locale } = useI18n();
  const [dismissed, setDismissed] = useState(readDismissed);
  const { data = [] } = useQuery({
    queryKey: queryKeys.platform('announcements', locale),
    queryFn: platformApi.announcements,
    retry: false,
  });
  const visible = data.filter(({ id, version }) => !dismissed.includes(`${id}:${version}`));
  if (visible.length === 0) return null;

  const dismiss = (key: string) => {
    // Seules les annonces encore affichées sont retenues : la liste ne grossit pas
    const next = [
      ...dismissed.filter((old) => data.some(({ id, version }) => `${id}:${version}` === old)),
      key,
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setDismissed(next);
  };

  return (
    <section aria-label={t('announcement.region')} className="mb-6 space-y-3">
      {visible.map(({ id, level, title, body, version }) => (
        <Alert
          key={id}
          tone={level}
          action={
            <button
              type="button"
              aria-label={t('announcement.dismiss')}
              onClick={() => dismiss(`${id}:${version}`)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        >
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 whitespace-pre-line">{body}</p>
        </Alert>
      ))}
    </section>
  );
}
