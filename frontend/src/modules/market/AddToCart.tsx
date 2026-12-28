import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ShoppingCart } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Offer, OfferVariant } from '../../shared/types';
import { QuantityInput } from './QuantityInput';
import { MAX_LINES, useCartStore } from './useCart';

/** Quantité et ajout au panier. Rien n'est réservé : le stock se vérifie encore dans le panier. */
export function AddToCart({ offer, variant }: { offer: Offer; variant: OfferVariant | undefined }) {
  const { t } = useI18n();
  const add = useCartStore((state) => state.add);
  const [quantity, setQuantity] = useState(1);
  const [result, setResult] = useState<'added' | 'full' | 'noVariant' | null>(null);
  const { availability } = variant ?? offer;
  if (availability === 'out') return null;

  const send = () => {
    if (offer.variants.length > 0 && !variant) return setResult('noVariant');
    const title = variant ? `${offer.title} (${variant.name})` : offer.title;
    const line = { listing_id: offer.id, variant_id: variant?.id ?? null, quantity, title };
    setResult(add(line) ? 'added' : 'full');
    setQuantity(1);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <QuantityInput name={offer.title} value={quantity} onChange={setQuantity} />
        <Button variant="market" size="lg" className="flex-1 basis-48" onClick={send}>
          <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          {t('cart.add')}
        </Button>
      </div>
      {/* Toujours présent : une lecture vocale n'annonce que ce qui change dans une zone déjà là */}
      <div role="status">
        {result === 'added' && (
          <p className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
            <span className="inline-flex items-center gap-2 text-profit-800 dark:text-profit-400">
              <Check className="h-4 w-4" aria-hidden="true" />
              {t('cart.added')}
            </span>
            <Link
              to="/market/cart"
              className="inline-flex min-h-11 items-center rounded text-market-700 underline dark:text-market-400"
            >
              {t('cart.see')}
            </Link>
          </p>
        )}
      </div>
      {(result === 'full' || (result === 'noVariant' && !variant)) && (
        <Alert tone="error">
          {result === 'full' ? t('cart.full', { count: MAX_LINES }) : t('cart.chooseFirst')}
        </Alert>
      )}
    </div>
  );
}
