import { ComingSoon } from '../../shared/components/ComingSoon';
import { ShoppingCart } from 'lucide-react';

export function Sales() {
  return (
    <ComingSoon
      title="Gestion des ventes"
      description="Créez vos devis, bons de commande clients, factures et suivez les encaissements. Générez les documents commerciaux."
      icon={<ShoppingCart className="h-8 w-8" />}
      features={[
        'Devis, bons de commande et factures clients',
        'Gestion des clients et conditions commerciales',
        'Suivi des encaissements et relances',
        'Gestion des retours et avoirs',
        'Documents : factures, BL, étiquettes',
        'Analyse ventes par client, produit, zone'
      ]}
    />
  );
}