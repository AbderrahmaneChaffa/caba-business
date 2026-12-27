import { ComingSoon } from '../../shared/components/ComingSoon';
import { ShoppingBag } from 'lucide-react';

export function Purchases() {
  return (
    <ComingSoon
      title="Gestion des achats"
      description="Enregistrez vos bons de commande, suivez les réceptions, gérez les factures fournisseurs et calculez les coûts d'approvisionnement."
      icon={<ShoppingBag className="h-8 w-8" />}
      features={[
        'Bons de commande et factures fournisseurs',
        'Réception partielle ou totale des marchandises',
        'Calcul automatique du coût d\'approvisionnement (landed cost)',
        'Gestion des paiements fournisseurs (échéances, avoirs)',
        'Rapprochement facture / bon de commande / réception',
        'Analyse des coûts par fournisseur et par produit'
      ]}
    />
  );
}