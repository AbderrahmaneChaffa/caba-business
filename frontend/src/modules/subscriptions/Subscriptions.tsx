import { ComingSoon } from '../../shared/components/ComingSoon';
import { CreditCard } from 'lucide-react';

export function Subscriptions() {
  return (
    <ComingSoon
      title="Abonnements et facturation"
      description="Gérez votre plan d'abonnement, suivez votre consommation, mettez à niveau ou résiliez."
      icon={<CreditCard className="h-8 w-8" />}
      features={[
        'Vue d\'ensemble du plan actuel et quotas',
        'Historique des factures et paiements',
        'Montée/descente de plan avec prorata',
        'Gestion des moyens de paiement',
        'Preuves de paiement et validation',
        'Portail en libre-service client'
      ]}
    />
  );
}