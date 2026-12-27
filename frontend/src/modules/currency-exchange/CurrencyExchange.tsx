import { ComingSoon } from '../../shared/components/ComingSoon';
import { ArrowRightLeft } from 'lucide-react';

export function CurrencyExchange() {
  return (
    <ComingSoon
      title="module.currencyExchange"
      description="Effectuez vos opérations de change, suivez les positions multi-devises et calculez les gains/pertes de change."
      icon={<ArrowRightLeft className="w-8 h-8" />}
      features={[
        'Enregistrement des opérations d\'achat/vente de devises',
        'Calcul automatique gains/pertes de change',
        'Suivi des positions par devise',
        'Réévaluation périodique des avoirs',
        'Rapport de change pour la comptabilité',
        'Intégration avec les taux de change'
      ]}
    />
  );
}
