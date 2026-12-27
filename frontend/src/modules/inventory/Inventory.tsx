import { ComingSoon } from '../../shared/components/ComingSoon';
import { Boxes } from 'lucide-react';

export function Inventory() {
  return (
    <ComingSoon
      title="Gestion des stocks"
      description="Suivez vos stocks en temps réel, gérez les entrepôts, les lots, les mouvements et les inventaires physiques."
      icon={<Boxes className="h-8 w-8" />}
      features={[
        'Stocks temps réel multi-entrepôts',
        'Gestion des lots et numéros de série',
        'Mouvements : entrée, sortie, transfert, ajustement',
        'Inventaire physique et tournante',
        'Valorisation stock (FIFO, CMUP, LIFO)',
        'Alertes stock bas, péremption, lente rotation'
      ]}
    />
  );
}