import type { ReactNode } from 'react';
import { Alert } from '../../shared/components/Alert';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Candidates } from './Candidates';

interface HeardNameProps {
  heard: string | null | undefined;
  /** Une fiche est choisie : le nom entendu reste affiché, pour vérifier que c'est la bonne. */
  isChosen: boolean;
  candidates: { id: string; name: string }[];
  onPick: (id: string) => void;
  /** Créer la fiche qui manque. */
  children?: ReactNode;
}

/** Nom entendu ou lu par l'assistant, sous le champ où choisir la fiche. */
export function HeardName({ heard, isChosen, candidates, onPick, children }: HeardNameProps) {
  const { t } = useI18n();
  if (!heard) return null;
  if (isChosen)
    return (
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('assistant.heard', { name: heard })}
      </p>
    );
  return (
    <Alert tone="warning">
      <div className="space-y-2">
        <p>
          {t(candidates.length > 0 ? 'assistant.whichOne' : 'assistant.noneLike', { name: heard })}
        </p>
        {candidates.length > 0 && <Candidates items={candidates} onPick={onPick} />}
        {children}
      </div>
    </Alert>
  );
}
