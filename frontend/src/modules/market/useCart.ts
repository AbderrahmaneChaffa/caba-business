import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { marketApi, queryKeys, type CartRequest } from '../../services/api';
import { useDebounced } from '../../shared/hooks/useDebounced';
import type { Cart, Fulfilment, WantedLine } from '../../shared/types';
import { useWilaya } from './useWilaya';

/** Mêmes limites que l'API. */
export const MAX_LINES = 50;
export const MAX_QUANTITY = 999;

const KEY = 'caba-market-cart';

/** Le nom sert à dire quel article n'est plus en vente ; prix et stock viennent toujours de l'API. */
export type KeptLine = WantedLine & { title: string };
type LineId = Pick<WantedLine, 'listing_id' | 'variant_id'>;

interface CartState {
  lines: KeptLine[];
  /** Adresse de la boutique et mode de remise choisi. */
  fulfilments: Record<string, Fulfilment>;
  /** Faux si le panier est plein. */
  add: (line: KeptLine) => boolean;
  setQuantity: (line: LineId, quantity: number) => void;
  remove: (lines: LineId[]) => void;
  setFulfilment: (store: string, fulfilment: Fulfilment) => void;
  clear: () => void;
}

const isSame = (a: LineId, b: LineId) =>
  a.listing_id === b.listing_id && a.variant_id === b.variant_id;
const bounded = (quantity: number) =>
  Math.min(Math.max(Math.trunc(quantity) || 1, 1), MAX_QUANTITY);

/** Panier gardé sur cet appareil, sans compte. Rien n'est réservé avant la commande. */
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      fulfilments: {},
      add: (line) => {
        const { lines } = get();
        const known = lines.find((item) => isSame(item, line));
        if (!known && lines.length >= MAX_LINES) return false;
        set({
          lines: known
            ? lines.map((item) =>
                item === known
                  ? { ...line, quantity: bounded(item.quantity + line.quantity) }
                  : item
              )
            : [...lines, { ...line, quantity: bounded(line.quantity) }],
        });
        return true;
      },
      setQuantity: (line, quantity) =>
        set(({ lines }) => ({
          lines: lines.map((item) =>
            isSame(item, line) ? { ...item, quantity: bounded(quantity) } : item
          ),
        })),
      remove: (gone) =>
        set(({ lines }) => ({
          lines: lines.filter((item) => !gone.some((line) => isSame(line, item))),
        })),
      setFulfilment: (store, fulfilment) =>
        set(({ fulfilments }) => ({ fulfilments: { ...fulfilments, [store]: fulfilment } })),
      clear: () => set({ lines: [], fulfilments: {} }),
    }),
    { name: KEY, version: 1, partialize: ({ lines, fulfilments }) => ({ lines, fulfilments }) }
  )
);

// Un article ajouté dans un autre onglet : sans cette lecture, le prochain ajout d'ici l'effacerait
window.addEventListener('storage', ({ key }) => {
  if (key === KEY) void useCartStore.persist.rehydrate();
});

export const useCartCount = () =>
  useCartStore(({ lines }) => lines.reduce((sum, { quantity }) => sum + quantity, 0));

const EMPTY: Cart = {
  stores: [],
  gone: [],
  subtotal: '0',
  delivery_fee: '0',
  total: '0',
  is_ready: false,
};

/** Le temps d'appuyer plusieurs fois sur « + » : une seule lecture part. */
const PAUSE = 300;

/** Panier aux prix et au stock du moment. Il se relit à chaque changement et à chaque visite. */
export function useCart() {
  const kept = useCartStore((state) => state.lines);
  const fulfilments = useCartStore((state) => state.fulfilments);
  const { wilaya } = useWilaya();
  const lines = kept.map(({ listing_id, variant_id, quantity }) => ({
    listing_id,
    variant_id,
    quantity,
  }));
  const wanted = JSON.stringify({ lines, wilaya: wilaya || null, fulfilments });
  const settled = useDebounced(wanted, PAUSE);
  const request = JSON.parse(settled) as CartRequest;
  const query = useQuery({
    queryKey: queryKeys.market('cart', request),
    queryFn: () => (request.lines.length === 0 ? EMPTY : marketApi.cart(request)),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 60_000,
    refetchOnMount: 'always',
  });
  return {
    kept,
    /** Ce que l'API a chiffré, et qui part tel quel dans la commande. */
    request,
    query,
    /** Les montants affichés ne sont pas encore ceux de ce panier. */
    isStale: wanted !== settled || query.isPlaceholderData,
  };
}
