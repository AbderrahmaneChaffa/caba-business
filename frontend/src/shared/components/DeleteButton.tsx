import { Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { ConfirmButton } from './ConfirmButton';

interface DeleteButtonProps {
  /** Nom de l'élément, repris dans la question. */
  name: string;
  /** Conséquence à connaître avant de confirmer. */
  consequence?: string;
  onDelete: () => Promise<unknown>;
  /** Icône seule, dans une liste. */
  compact?: boolean;
}

/** Suppression toujours confirmée. */
export function DeleteButton({ name, consequence, onDelete, compact = false }: DeleteButtonProps) {
  const { t } = useI18n();
  return (
    <ConfirmButton
      trigger={
        compact ? (
          <Button variant="ghost" size="icon" aria-label={t('common.deleteItem', { name })}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="outline">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t('common.delete')}
          </Button>
        )
      }
      question={t('common.deleteQuestion', { name })}
      consequence={consequence ?? t('common.deleteFinal')}
      confirmLabel={t('common.delete')}
      onConfirm={onDelete}
    />
  );
}
