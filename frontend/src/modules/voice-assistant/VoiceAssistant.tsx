import { ComingSoon } from '../../shared/components/ComingSoon';
import { Mic2 } from 'lucide-react';

export function VoiceAssistant() {
  return (
    <ComingSoon
      title="Assistant vocal"
      description="Enregistrez vos notes vocales, dictez vos dépenses et achats, l'IA extrait les données structurées."
      icon={<Mic2 className="h-8 w-8" />}
      features={[
        'Enregistrement vocal multilingue (FR, AR, EN)',
        'Transcription automatique (Whisper/IA)',
        'Extraction intelligente : montant, devise, catégorie, fournisseur',
        'Confirmation vocale avant validation',
        'Historique des interactions',
        'Mode hors-ligne avec synchronisation'
      ]}
    />
  );
}