import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { openBlob } from '../../shared/utils/openBlob';

/** Pages du document lu, à garder sous les yeux pendant la vérification. */
export function PageImages({ pages }: { pages: Blob[] }) {
  const { t } = useI18n();
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const created = pages.map((page) => URL.createObjectURL(page));
    setUrls(created);
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [pages]);

  return (
    <ul
      tabIndex={0}
      aria-label={t('assistant.pages')}
      className="max-h-96 space-y-4 overflow-y-auto rounded-lg border border-neutral-200 bg-neutral-100 p-3 dark:border-neutral-800 dark:bg-neutral-900"
    >
      {urls.map((url, index) => (
        <li key={url} className="space-y-2">
          <img
            src={url}
            alt={t('assistant.page', { number: index + 1 })}
            className="mx-auto max-w-full rounded"
          />
          <Button variant="ghost" size="sm" onClick={() => pages[index] && openBlob(pages[index])}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            {t('assistant.openPage', { number: index + 1 })}
          </Button>
        </li>
      ))}
    </ul>
  );
}
