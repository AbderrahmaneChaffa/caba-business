import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { useMutations } from '../hooks/useCatalog';
import { useErrorMessage } from '../hooks/useErrorMessage';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { DeleteButton } from './DeleteButton';

interface RecordActionsProps {
  resource: 'suppliers' | 'products' | 'customers';
  id: string;
  name: string;
  active: boolean;
  /** Ouvre la fiche dans une fenêtre ; sinon elle a sa propre page. */
  onEdit?: () => void;
}

/** Modifier, archiver ou supprimer une fiche, selon les permissions du membre. */
export function RecordActions({ resource, id, name, active, onEdit }: RecordActionsProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const { save, remove } = useMutations(resource);
  const [saving, setSaving] = useState(false);
  // Un seul droit couvre toute la gestion des clients
  const right = (action: 'edit' | 'delete') =>
    resource === 'customers' ? 'manage_customers' : (`${action}_${resource}` as const);
  const edit = (
    <>
      <Pencil className="h-4 w-4" aria-hidden="true" />
      {t('common.edit')}
    </>
  );

  const toggleArchive = async () => {
    setSaving(true);
    try {
      await save(id, { is_active: !active });
      toast.success(t(active ? 'common.archived' : 'common.restored'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
    setSaving(false);
  };

  return (
    <>
      {can(right('edit')) && (
        <>
          {onEdit ? (
            <Button onClick={onEdit}>{edit}</Button>
          ) : (
            <Button asChild>
              <Link to={`/${resource}/${id}/edit`}>{edit}</Link>
            </Button>
          )}
          <Button variant="outline" loading={saving} onClick={() => void toggleArchive()}>
            {active ? (
              <Archive className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
            )}
            {t(active ? 'common.archive' : 'common.restore')}
          </Button>
        </>
      )}
      {can(right('delete')) && (
        <DeleteButton
          name={name}
          onDelete={async () => {
            if (await remove(id)) void navigate(`/${resource}`, { replace: true });
          }}
        />
      )}
    </>
  );
}
