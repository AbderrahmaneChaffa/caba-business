import { ComingSoon } from '../../shared/components/ComingSoon';
import { FileText } from 'lucide-react';

export function Reports() {
  return (
    <ComingSoon
      title="Rapports et exports"
      description="Générez tous vos rapports standards et personnalisés : comptabilité, fiscalité, gestion, exports Excel/PDF."
      icon={<FileText className="h-8 w-8" />}
      features={[
        'Rapports comptables (Grand livre, Balance, Résultat)',
        'Déclarations fiscales (TVA, IRG, IBS)',
        'Rapports de gestion (Tableaux de bord, KPIs)',
        'Exports Excel/PDF/CSV personnalisables',
        'Planification d\'envois automatiques par email',
        'API pour intégration BI externe'
      ]}
    />
  );
}