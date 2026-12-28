import { useState } from 'react';
import toast from 'react-hot-toast';
import { useI18n } from '../i18n/I18nProvider';
import { openBlob } from '../utils/openBlob';

interface FileLinkProps {
  name: string;
  load: () => Promise<Blob>;
}

/** Fichier privé : il est demandé à l'API avec la session, puis ouvert dans un onglet. */
export function FileLink({ name, load }: FileLinkProps) {
  const { t } = useI18n();
  const [isLoading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);
    try {
      openBlob(await load());
    } catch {
      toast.error(t('document.failed'));
    }
    setLoading(false);
  };

  return (
    <button
      type="button"
      dir="auto"
      disabled={isLoading}
      onClick={() => void open()}
      aria-label={t('document.open', { name })}
      className="block max-w-full truncate rounded text-start font-medium rtl:text-right underline underline-offset-2 hover:no-underline disabled:opacity-60"
    >
      <bdi>{name}</bdi>
    </button>
  );
}
