import { create } from 'zustand';
import type { DeliveryRate, ShopDelivery } from '../../shared/types';
import { isNegative, subtract } from '../../shared/utils/decimal';

const KEY = 'caba-market-wilaya';

/** Wilaya de livraison choisie une fois, reprise sur chaque fiche et dans la commande. */
export const useWilaya = create<{ wilaya: string; setWilaya: (wilaya: string) => void }>((set) => ({
  wilaya: localStorage.getItem(KEY) ?? '',
  setWilaya: (wilaya) => {
    localStorage.setItem(KEY, wilaya);
    set({ wilaya });
  },
}));

export const rateFor = (delivery: ShopDelivery, wilaya: string): DeliveryRate | undefined =>
  delivery.delivery_enabled
    ? delivery.rates.find((rate) => String(rate.wilaya) === wilaya)
    : undefined;

/** Livraison offerte dès ce montant d'achats dans la boutique. */
export const isFree = (delivery: ShopDelivery, subtotal: string) =>
  delivery.free_delivery_from !== null &&
  !isNegative(subtract(subtotal, delivery.free_delivery_from));
