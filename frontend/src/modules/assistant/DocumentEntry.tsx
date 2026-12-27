import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { assistantApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { EntryProps } from './entry';
import { PageImages } from './PageImages';
import { MAX_PAGES, preparePages, type DocumentPages } from './pages';
import { ReadButtons } from './ReadButtons';

const KINDS = [
  { kind: 'purchase', permission: 'create_purchases' },
  { kind: 'expense', permission: 'create_expenses' },
] as const;
type Kind = (typeof KINDS)[number]['kind'];

/** Photo ou PDF d'une facture d'achat ou d'un reçu. */
export function DocumentEntry({ isReading, onRead, onStop }: EntryProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const kinds = KINDS.filter(({ permission }) => can(permission));
  const [kind, setKind] = useState<Kind>(kinds[0]?.kind ?? 'purchase');
  const [chosen, setChosen] = useState<(DocumentPages & { files: File[] }) | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const choose = async (files: File[]) => {
    setIsPreparing(true);
    setIsUnreadable(false);
    setChosen(null);
    try {
      setChosen({ files, ...(await preparePages(files)) });
    } catch {
      setIsUnreadable(true);
    }
    setIsPreparing(false);
    // Permet de choisir de nouveau le même fichier
    if (input.current) input.current.value = '';
  };

  return (
    <form
      noValidate
      aria-labelledby="document-entry"
      onSubmit={(event) => {
        event.preventDefault();
        if (!chosen) return;
        const { files, pages, checksum } = chosen;
        onRead({ files, pages }, (workspaceId, signal) =>
          assistantApi.readDocument(workspaceId, { kind, pages, checksum }, signal)
        );
      }}
      className="card space-y-4 p-5 sm:p-6"
    >
      <div>
        <h2 id="document-entry" className="font-semibold">
          {t('assistant.document')}
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t('assistant.documentHint', { count: MAX_PAGES })}
        </p>
      </div>
      {kinds.length > 1 && (
        <fieldset className="flex flex-wrap gap-x-6 gap-y-1">
          <legend className="sr-only">{t('assistant.documentKind')}</legend>
          {kinds.map((option) => (
            <CheckboxField
              key={option.kind}
              type="radio"
              name="document-kind"
              label={t(`assistant.document.${option.kind}`)}
              checked={kind === option.kind}
              disabled={isReading}
              onChange={() => setKind(option.kind)}
            />
          ))}
        </fieldset>
      )}
      <Button
        variant="outline"
        loading={isPreparing}
        disabled={isReading}
        onClick={() => input.current?.click()}
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
        {t(chosen ? 'assistant.otherFile' : 'assistant.chooseFile')}
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        tabIndex={-1}
        aria-label={t('assistant.chooseFile')}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          if (files.length > 0) void choose(files);
        }}
      />
      {isUnreadable && <Alert tone="error">{t('assistant.unreadable')}</Alert>}
      {chosen && (
        <>
          <PageImages pages={chosen.pages} />
          {chosen.skipped > 0 && (
            <Alert tone="warning">{t('assistant.skippedPages', { count: chosen.skipped })}</Alert>
          )}
          <ReadButtons isReading={isReading} onStop={onStop} />
        </>
      )}
    </form>
  );
}
