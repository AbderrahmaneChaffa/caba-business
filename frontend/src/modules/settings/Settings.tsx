import { ComingSoon } from '../../shared/components/ComingSoon';
import { Settings as SettingsIcon } from 'lucide-react';

export function Settings() {
  return (
    <ComingSoon
      title="module.settings"
      description="Configurez votre espace de travail, gérez les utilisateurs, les rôles, les devises et les préférences d'affichage."
      icon={<SettingsIcon className="w-8 h-8" />}
      features={[
        'Profil utilisateur et préférences (langue, thème, fuseau horaire)',
        'Gestion des membres de l\'espace de travail',
        'Rôles et permissions personnalisés',
        'Devises, taux de change et formats',
        'Intégrations API et webhooks',
        'Notifications et alertes'
      ]}
    />
  );
}
