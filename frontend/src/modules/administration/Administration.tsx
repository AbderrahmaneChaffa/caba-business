import { ComingSoon } from '../../shared/components/ComingSoon';
import { Shield } from 'lucide-react';

export function Administration() {
  return (
    <ComingSoon
      title="Administration"
      description="Supervision globale de la plateforme : gestion des espaces de travail, abonnements, utilisateurs et audit."
      icon={<Shield className="h-8 w-8" />}
      features={[
        'Vue d\'ensemble de tous les espaces de travail',
        'Gestion des plans d\'abonnement et facturation',
        'Modération des utilisateurs et espaces',
        'Logs d\'audit et conformité',
        'Configuration système globale',
        'Statistiques d\'utilisation plateforme'
      ]}
    />
  );
}