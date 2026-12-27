import { ComingSoon } from '../../shared/components/ComingSoon';
import { TrendingUp } from 'lucide-react';

export function Profitability() {
  return (
    <ComingSoon
      title="module.profitability"
      description="Analysez la rentabilité par voyage, produit, client ou période. Identifez vos leviers de marge."
      icon={<TrendingUp className="h-8 w-8" />}
      features={[
        'Rentabilité par voyage (marge brute/nette)',
        'Rentabilité par produit (coût complet vs prix vente)',
        'Rentabilité par client (CA, marge, encours)',
        'Analyse des coûts fixes vs variables',
        'Simulation de prix et scénarios',
        'Tableaux de bord exécutifs',
      ]}
    />
  );
}
