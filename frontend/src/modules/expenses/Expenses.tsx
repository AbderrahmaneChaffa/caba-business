import { ComingSoon } from '../../shared/components/ComingSoon';
import { Receipt } from 'lucide-react';

export function Expenses() {
  return (
    <ComingSoon
      title="Gestion des dépenses"
      description="Enregistrez toutes vos dépenses professionnelles, allouez-les aux voyages ou projets, et suivez la budgétisation."
      icon={<Receipt className="h-8 w-8" />}
      features={[
        'Saisie des dépenses avec pièces justificatives (OCR)',
        'Catégorisation personnalisable des dépenses',
        'Allocation aux voyages, projets ou centres de coûts',
        'Règles de répartition (équitable, au prorata, manuel)',
        'Workflow de validation et approbation',
        'Intégration comptable et export'
      ]}
    />
  );
}