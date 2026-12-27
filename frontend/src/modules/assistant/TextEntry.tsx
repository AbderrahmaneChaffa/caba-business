import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Mic, Square } from 'lucide-react';
import { assistantApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { TextareaField } from '../../shared/components/SelectField';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { EntryProps } from './entry';
import { ReadButtons } from './ReadButtons';
import { useDictation } from './useDictation';

const MAX_LENGTH = 2000;
const LANGUAGES = [
  { code: 'fr-FR', name: 'Français', locale: 'fr' },
  { code: 'ar-DZ', name: 'العربية (الجزائر)', locale: 'ar' },
  { code: 'en-US', name: 'English', locale: 'en' },
];
const LANGUAGE_KEY = 'caba-dictation';

/** Une opération ou une question, écrite ou dictée. */
export function TextEntry({
  isReading,
  onRead,
  onStop,
  canWrite,
  canDictate,
}: EntryProps & { canWrite: boolean; canDictate: boolean }) {
  const { t, locale } = useI18n();
  const state = useLocation().state as { text?: string } | null;
  const [text, setText] = useState(state?.text ?? '');
  const [isDictated, setIsDictated] = useState(false);
  const [error, setError] = useState<string>();
  /** La langue parlée n'est pas toujours celle de l'écran : le dernier choix est retenu. */
  const [language, setLanguage] = useState(
    () =>
      localStorage.getItem(LANGUAGE_KEY) ??
      LANGUAGES.find((option) => option.locale === locale)?.code ??
      'fr-FR'
  );
  const dictation = useDictation((spoken) => {
    setIsDictated(true);
    setError(undefined);
    setText((current) => `${current.trimEnd()} ${spoken}`.trimStart().slice(0, MAX_LENGTH));
  });

  const submit = () => {
    const sentence = text.trim();
    if (sentence.length < 3) return setError(t('assistant.textRequired'));
    const isVoice = canDictate && (isDictated || !canWrite);
    onRead({ text: sentence }, (workspaceId, signal) =>
      assistantApi.readText(
        workspaceId,
        { text: sentence, source: isVoice ? 'voice' : 'text' },
        signal
      )
    );
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="card space-y-4 p-5 sm:p-6"
    >
      <TextareaField
        label={t('assistant.text')}
        rows={4}
        dir="auto"
        maxLength={MAX_LENGTH}
        value={text}
        error={error}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
      />
      <div className="text-sm text-neutral-600 dark:text-neutral-400">
        <p>{t('assistant.examples')}</p>
        <ul className="mt-1 list-disc space-y-0.5 ps-5">
          <li>{t('assistant.example.purchase')}</li>
          <li>{t('assistant.example.expense')}</li>
          <li>{t('assistant.example.sale')}</li>
          <li>{t('assistant.example.question')}</li>
        </ul>
      </div>
      {canDictate && dictation.isSupported && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            disabled={isReading}
            aria-pressed={dictation.isListening}
            onClick={() => (dictation.isListening ? dictation.stop() : dictation.start(language))}
          >
            {dictation.isListening ? (
              <Square className="h-4 w-4 text-loss-600 dark:text-loss-400" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden="true" />
            )}
            {t(dictation.isListening ? 'assistant.stopMic' : 'assistant.mic')}
          </Button>
          <select
            aria-label={t('assistant.spokenLanguage')}
            value={language}
            disabled={dictation.isListening}
            onChange={(event) => {
              setLanguage(event.target.value);
              localStorage.setItem(LANGUAGE_KEY, event.target.value);
            }}
            className="input h-11 w-auto py-0"
          >
            {LANGUAGES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          {dictation.isListening && (
            <p role="status" className="min-w-0 basis-full text-sm">
              {dictation.heard ? <bdi>{dictation.heard}</bdi> : t('assistant.listening')}
            </p>
          )}
        </div>
      )}
      {canDictate && !dictation.isSupported && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('assistant.micUnsupported')}
        </p>
      )}
      {dictation.problem && <Alert tone="warning">{t(dictation.problem)}</Alert>}
      <ReadButtons isReading={isReading} disabled={dictation.isListening} onStop={onStop} />
    </form>
  );
}
