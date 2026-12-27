import { ComingSoon } from '../../shared/components/ComingSoon';
import { ShoppingBag } from 'lucide-react';

export function Purchases() {
  return (
    <ComingSoon
      title="module.purchases"
      description="Enregistrez vos bons de commande, suivez les réceptions, gérez les factures fournisseurs et calculez les coûts d'approvisionnement."
      icon={<ShoppingBag className="w-8 h-8" />}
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
