import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { ComingSoon } from '../../shared/components/ComingSoon';
import { MapPin } from 'lucide-react';

export function Trips() {
  const { currentWorkspace } = useWorkspace();

  return (
    <ComingSoon
      title="Gestion des voyages"
      description="Planifiez et suivez vos voyages d'affaires, gérez les budgets et calculez la rentabilité par voyage."
      icon={<MapPin className="h-8 w-8" />}
      features={[
        'Création de voyages avec pays/ville de destination',
        'Gestion des budgets par voyage (multi-devises)',
        'Suivi des dépenses par voyage',
        'Calcul automatique de la rentabilité',
        'Comparaison entre voyages',
        'Import/export des données de voyage'
      ]}
    />
  );
}