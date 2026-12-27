import { Button } from '../../shared/components/Button';
import { useI18n } from '../../shared/i18n/I18nProvider';

/** Fiches qui ressemblent au nom entendu : la personne choisit, l'application ne devine pas. */
export function Candidates({
  items,
  onPick,
}: {
  items: { id: string; name: string }[];
  onPick: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('assistant.candidates')} className="flex flex-wrap gap-2">
      {items.map(({ id, name }) => (
        <Button key={id} variant="outline" className="py-1.5" onClick={() => onPick(id)}>
          <bdi>{name}</bdi>
        </Button>
      ))}
    </div>
  );
}
