import { ComingSoon } from '../../shared/components/ComingSoon';
import { Truck } from 'lucide-react';

export function Suppliers() {
  return (
    <ComingSoon
      title="Gestion des fournisseurs"
      description="Centralisez vos fournisseurs, gérez les contacts, suivez l'historique des achats et négociez les meilleurs prix."
      icon={<Truck className="h-8 w-8" />}
      features={[
        'Fiche fournisseur complète (adresse, contacts, conditions)',
        'Historique des achats par fournisseur',
        'Gestion des contacts multiples',
        'Évaluation et notation des fournisseurs',
        'Alertes de réapprovisionnement',
        'Comparaison de prix entre fournisseurs'
      ]}
    />
  );
}