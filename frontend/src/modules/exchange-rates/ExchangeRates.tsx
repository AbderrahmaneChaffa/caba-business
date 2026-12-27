import { ComingSoon } from '../../shared/components/ComingSoon';
import { DollarSign } from 'lucide-react';

export function ExchangeRates() {
  return (
    <ComingSoon
      title="module.exchangeRates"
      description="Gérez les taux de change officiels, réels et personnalisés pour toutes vos devises. Suivez l'historique et les alertes."
      icon={<DollarSign className="h-8 w-8" />}
      features={[
        "Taux officiels (Banque d'Algérie, BCE, etc.)",
        'Taux réels de transaction saisis manuellement',
        'Taux personnalisés par fournisseur/client',
        'Historique complet avec graphiques',
        'Alertes de variation significative',
        'Import automatique via API bancaires',
      ]}
    />
  );
}
