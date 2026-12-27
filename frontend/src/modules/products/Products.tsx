import { ComingSoon } from '../../shared/components/ComingSoon';
import { Package } from 'lucide-react';

export function Products() {
  return (
    <ComingSoon
      title="Gestion des produits"
      description="Cataloguez vos produits, gérez les variantes, codes-barres, unités de mesure et suivez les stocks en temps réel."
      icon={<Package className="h-8 w-8" />}
      features={[
        'Catalogue produits avec catégories hiérarchiques',
        'Gestion des variantes (tailles, couleurs, etc.)',
        'Codes-barres et SKU uniques',
        'Unités de mesure et conversions',
        'Prix d\'achat et de vente multi-devises',
        'Seuils d\'alerte de stock bas'
      ]}
    />
  );
}