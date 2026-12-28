import { Store, Truck } from 'lucide-react';
import { ComboboxField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ShopDelivery } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { useDelay } from './offerText';
import { rateFor, useWilaya } from './useWilaya';

/** Prix et délai de livraison dans la wilaya du visiteur, puis le retrait. */
export function DeliveryEstimate({
  delivery,
  pickupWilaya,
  note,
  pickupNote,
}: {
  delivery: ShopDelivery;
  pickupWilaya: number | null;
  note?: string | null;
  pickupNote?: string | null;
}) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const names = useMarketNames();
  const delay = useDelay();
  const { wilaya, setWilaya } = useWilaya();
  const rate = rateFor(delivery, wilaya);

  return (
    <div className="space-y-5">
      {delivery.delivery_enabled && (
        <div className="flex gap-3">
          <Truck
            className="mt-0.5 h-5 w-5 shrink-0 text-market-600 dark:text-market-400"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <ComboboxField
              label={t('market.deliverTo')}
              value={wilaya}
              onChange={(event) => setWilaya(event.target.value)}
              source={names.source}
              options={names.wilayaOptions}
              placeholder={t('market.chooseWilaya')}
              className="max-w-xs"
            />
            <p role="status" className="text-sm">
              {rate ? (
                <>
                  <strong>{isZero(rate.fee) ? t('market.free') : amount(rate.fee)}</strong>
                  {delay(rate) && <span> · {delay(rate)}</span>}
                </>
              ) : (
                wilaya && (
                  <span className="text-loss-700 dark:text-loss-400">
                    {t('market.notDelivered', { name: names.wilaya(Number(wilaya)) })}
                  </span>
                )
              )}
            </p>
            {delivery.free_delivery_from !== null && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('market.freeFrom', { amount: amount(delivery.free_delivery_from) })}
              </p>
            )}
            {note && (
              <p
                dir="auto"
                className="whitespace-pre-line text-sm text-neutral-600 dark:text-neutral-400"
              >
                {note}
              </p>
            )}
          </div>
        </div>
      )}
      {delivery.pickup_enabled && (
        <div className="flex gap-3">
          <Store
            className="mt-0.5 h-5 w-5 shrink-0 text-market-600 dark:text-market-400"
            aria-hidden="true"
          />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              {t('market.pickup', { name: names.wilaya(pickupWilaya) })}
            </p>
            {pickupNote && (
              <p
                dir="auto"
                className="mt-1 whitespace-pre-line text-neutral-600 dark:text-neutral-400"
              >
                {pickupNote}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
