import { Sparkles } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useI18n } from '../../shared/i18n/I18nProvider';

/** Lancer une lecture, puis pouvoir l'arrêter. */
export function ReadButtons({
  isReading,
  disabled = false,
  onStop,
}: {
  isReading: boolean;
  disabled?: boolean;
  onStop: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" loading={isReading} disabled={disabled}>
        {!isReading && <Sparkles className="h-4 w-4" aria-hidden="true" />}
        {t('assistant.prepare')}
      </Button>
      {isReading && (
        <>
          <Button variant="ghost" onClick={onStop}>
            {t('common.cancel')}
          </Button>
          <p role="status" className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('assistant.reading')}
          </p>
        </>
      )}
    </div>
  );
}
