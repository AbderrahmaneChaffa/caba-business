import { ComingSoon } from '../../shared/components/ComingSoon';
import { Users } from 'lucide-react';

export function Customers() {
  return (
    <ComingSoon
      title="Gestion des clients"
      description="Centralisez vos clients, gérez les contacts, suivez l'historique commercial et les encours."
      icon={<Users className="h-8 w-8" />}
      features={[
        'Fiche client complète (infos, contacts, adresses)',
        'Historique des achats et factures',
        'Encours clients et limites de crédit',
        'Relances automatiques impayés',
        'Segmentation et scoring clients',
        'Export pour CRM et mailing'
      ]}
    />
  );
}