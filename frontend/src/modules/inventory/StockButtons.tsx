import { useState } from 'react';
import { ArrowLeftRight, ClipboardCheck } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ProductStock } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { AdjustmentForm } from './AdjustmentForm';
import { TransferForm } from './TransferForm';

/** Corriger ou transférer, pour un produit déjà choisi ou non. */
export function StockButtons({ stock }: { stock?: ProductStock }) {
  const { t } = useI18n();
  const canMove = usePermissions()('manage_stock_movements');
  const warehouses = (useWarehouses(canMove).data ?? []).filter(({ is_active }) => is_active);
  const [dialog, setDialog] = useState<'adjust' | 'transfer' | null>(null);
  if (!canMove) return null;

  const close = () => setDialog(null);
  const product = stock && { product: stock.product };
  // Là où se trouve la marchandise, si le dépôt par défaut n'en a pas
  const from = stock?.places.find(({ on_hand }) => !isZero(on_hand))?.warehouse.id;
  return (
    <>
      <Button onClick={() => setDialog('adjust')}>
        <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
        {t('adjust.action')}
      </Button>
      {warehouses.length > 1 && (!stock || from) && (
        <Button variant="outline" onClick={() => setDialog('transfer')}>
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          {t('transfer.action')}
        </Button>
      )}
      {dialog === 'adjust' && <AdjustmentForm {...product} onClose={close} />}
      {dialog === 'transfer' && (
        <TransferForm {...product} from={from} warehouses={warehouses} onClose={close} />
      )}
    </>
  );
}
