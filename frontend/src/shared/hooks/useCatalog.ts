import {
  hashKey,
  keepPreviousData,
  useQuery,
  useQueryClient,
  type Query,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import toast from 'react-hot-toast';
import { catalogApi, queryKeys, toApiFailure, type ListParams } from '../../services/api';
import { readOrRecall, recall } from '../../services/offline/kept';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useI18n } from '../i18n/I18nProvider';
import type { AllocationMethod, Currency, Product } from '../types';
import { parseDecimal } from '../utils/decimal';
import { searchProducts } from '../utils/searchProducts';
import {
  allQuery,
  recentProductsQuery,
  suppliersQuery,
  tripsQuery,
  type Item,
  type Resource,
} from './catalogQueries';
import { useErrorMessage } from './useErrorMessage';
import { usePermissions } from './usePermissions';
import { useSendKey } from './useSendKey';

/** Ce que l'écriture d'une ressource peut changer ailleurs : noms affichés, nombre de produits… */
const DEPENDENTS: Record<
  Resource,
  (Resource | 'suggestedRate' | 'dashboard' | 'stock' | 'invoices' | 'profitability' | 'listings')[]
> = {
  currencies: ['exchangeRates', 'suppliers', 'trips', 'currencyExchanges', 'purchases', 'expenses'],
  units: ['products', 'purchases', 'sales', 'stock', 'profitability'],
  categories: ['products', 'stock'],
  expenseCategories: ['trips', 'purchases', 'expenses', 'profitability'],
  exchangeRates: ['suggestedRate'],
  suppliers: ['products', 'purchases', 'stock'],
  customers: ['sales'],
  // Un poids renseigné peut débloquer la répartition d'une dépense
  products: [
    'categories',
    'purchases',
    'expenses',
    'trips',
    'stock',
    'sales',
    'dashboard',
    'profitability',
    'listings',
  ],
  trips: ['exchangeRates', 'currencyExchanges', 'purchases', 'expenses', 'profitability'],
  currencyExchanges: ['exchangeRates', 'suggestedRate'],
  paymentMethods: ['purchases', 'sales'],
  // Bilan du voyage, historique de prix du produit, totaux du tableau de bord, marchandise reçue
  purchases: ['trips', 'products', 'expenses', 'dashboard', 'stock', 'profitability'],
  // Solde du client, pièces sorties, chiffre d'affaires, état de paiement des factures
  sales: ['customers', 'stock', 'dashboard', 'invoices', 'profitability', 'listings'],
  // Une dépense tardive change le coût des pièces encore en stock
  expenses: ['trips', 'purchases', 'dashboard', 'stock', 'profitability'],
};

/** Identifiant de l'espace courant ; RequireWorkspace garantit qu'il existe. */
export function useWorkspaceId() {
  return useWorkspace().currentWorkspace?.id ?? '';
}

/** Liste complète d'un petit référentiel (devises, unités, catégories). */
export function useAll<R extends Resource>(name: R, enabled = true) {
  const workspaceId = useWorkspaceId();
  return useQuery({ ...allQuery(workspaceId, name), enabled: enabled && workspaceId !== '' });
}

/** Tous les fournisseurs, pour une liste déroulante. Null sans la permission de les consulter. */
export function useSupplierOptions() {
  const workspaceId = useWorkspaceId();
  const allowed = usePermissions()('view_suppliers');
  return useQuery({ ...suppliersQuery(workspaceId, allowed), enabled: workspaceId !== '' });
}

/** Tous les voyages, pour une liste déroulante. */
export function useTripOptions() {
  const workspaceId = useWorkspaceId();
  const allowed = usePermissions()('view_trips');
  return useQuery({ ...tripsQuery(workspaceId, allowed), enabled: workspaceId !== '' });
}

/** Produits actifs correspondant à une recherche, avec leurs unités et variantes. */
export function useProductOptions(search: string, enabled: boolean) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'products', 'options', search),
    networkMode: 'always',
    queryFn: () =>
      readOrRecall(
        () => catalogApi.productOptions(workspaceId, search),
        async () => {
          const recent = await recall<Product[]>(recentProductsQuery(workspaceId).queryKey);
          return recent && { data: searchProducts(recent.data, search) };
        }
      ),
    enabled: enabled && workspaceId !== '',
    placeholderData: keepPreviousData,
  });
}

export function usePriceHistory(productId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'purchases', 'prices', productId),
    queryFn: () => catalogApi.priceHistory(workspaceId, productId),
  });
}

export function useTripSummary(id: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'trips', 'summary', id),
    queryFn: () => catalogApi.tripSummary(workspaceId, id),
  });
}

export function useLandedCost(of: 'purchases' | 'trips', id: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, of, 'landedCost', id),
    queryFn: () => catalogApi.landedCost(workspaceId, of, id),
  });
}

export function useCostVersions(purchaseId: string, itemId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'purchases', 'costVersions', itemId),
    queryFn: () => catalogApi.costVersions(workspaceId, purchaseId, itemId),
  });
}

/** L'aperçu porte sur ce montant ; chaque part affichée s'en déduit sans interroger l'API à chaque frappe. */
export const PREVIEW_AMOUNT = '100000000';

/** Partage qu'une méthode donnerait entre les lignes d'achat concernées. */
export function useAllocationPreview(
  scope: { trip_id: string; purchase_id: string },
  method: AllocationMethod
) {
  const workspaceId = useWorkspaceId();
  const allowed = usePermissions()('allocate_expenses');
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'expenses', 'preview', scope, method),
    queryFn: () =>
      catalogApi.previewAllocation(workspaceId, {
        trip_id: scope.trip_id || null,
        purchase_id: scope.purchase_id || null,
        amount: PREVIEW_AMOUNT,
        allocation_type: method,
      }),
    enabled: allowed && (scope.trip_id !== '' || scope.purchase_id !== ''),
  });
}

/** Taux proposé pour une opération, à sa date et pour son voyage. */
export function useSuggestedRate(currencyId: string, date: string, tripId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'suggestedRate', currencyId, date, tripId),
    queryFn: () =>
      catalogApi.suggestRate(workspaceId, {
        currency_id: currencyId,
        date,
        trip_id: tripId || undefined,
      }),
    enabled: workspaceId !== '' && currencyId !== '' && date !== '',
  });
}

/**
 * Taux d'une opération en cours de saisie : celui tapé, sinon celui déjà enregistré tant que la
 * devise ne change pas, sinon celui proposé par l'API.
 */
export function useOperationRate(
  currency: Currency | undefined,
  { date, tripId, typed, saved }: OperationRateInput
) {
  const foreign = currency !== undefined && !currency.is_base;
  const kept = saved && saved.currency_id === currency?.id ? saved.exchange_rate : null;
  const suggested = useSuggestedRate(foreign && !kept ? currency.id : '', date, tripId);
  const known = kept ?? suggested.data?.rate ?? null;
  return {
    foreign,
    kept: kept !== null,
    known,
    /** Aucun taux connu à cette date : il faut le saisir. */
    missing: foreign && !known && suggested.isFetched,
    rate: foreign ? (parseDecimal(typed) ?? known) : currency ? '1' : null,
  };
}

interface OperationRateInput {
  date: string;
  tripId: string;
  typed: string;
  saved: { currency_id: string; exchange_rate: string } | undefined;
}

export function usePage<R extends Resource>(name: R, params: ListParams) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, name, 'page', params),
    queryFn: async () => {
      const page = await catalogApi[name].page(workspaceId, params);
      return { items: page.data as Item<R>[], meta: page.meta, totals: page.totals };
    },
    // Garde la page affichée pendant le chargement de la suivante, sauf d'un autre espace
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId ? keepPreviousData(previous) : undefined,
  });
}

export function useItem<R extends Resource>(name: R, id: string | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, name, 'item', id),
    queryFn: () => catalogApi[name].get(workspaceId, id ?? '') as Promise<Item<R>>,
    enabled: id !== undefined,
  });
}

/** Après une écriture, seules les données qui ont pu changer sont rechargées. */
export function useMutations<R extends Resource>(name: R) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const { t } = useI18n();
  const once = useSendKey();
  const refresh = useCallback(
    (known?: Query['queryKey']) =>
      Promise.all(
        [name, ...DEPENDENTS[name]].map((resource) =>
          queryClient.invalidateQueries({
            queryKey: queryKeys.business(workspaceId, resource),
            predicate: ({ queryKey }) => !known || hashKey(queryKey) !== hashKey(known),
          })
        )
      ),
    [queryClient, workspaceId, name]
  );

  /** La réponse contient la fiche à jour : inutile de la redemander. */
  const store = async (item: Item<R>) => {
    const key = queryKeys.business(workspaceId, name, 'item', item.id);
    queryClient.setQueryData(key, item);
    await refresh(key);
    return item;
  };

  return {
    /** Écriture lancée par un formulaire, qui affiche lui-même l'erreur. */
    store: async (action: (workspaceId: string, key: string) => Promise<Item<R>>) =>
      store(await once((key) => action(workspaceId, key))),
    /** Changement d'état d'une fiche. Renvoie faux, avec l'explication affichée, si l'API refuse. */
    act: async (action: (workspaceId: string) => Promise<Item<R>>) => {
      try {
        await store(await action(workspaceId));
        return true;
      } catch (error) {
        toast.error(errorMessage(error), { duration: 8000 });
        await refresh();
        return false;
      }
    },
    /** Une création envoyée deux fois n'est enregistrée qu'une fois ; « key » reprend celle d'une saisie gardée. */
    save: async (id: string | undefined, payload: Record<string, unknown>, key?: string) => {
      const send = (sendKey?: string) =>
        catalogApi[name].save(workspaceId, id, payload, sendKey) as Promise<Item<R>>;
      return store(await (id || key ? send(key) : once(send)));
    },
    /** Renvoie faux, avec l'explication affichée, si l'API refuse. */
    remove: async (id: string) => {
      try {
        await catalogApi[name].remove(workspaceId, id);
      } catch (error) {
        toast.error(errorMessage(error), { duration: 8000 });
        // Déjà supprimé ailleurs : la liste affichée est périmée
        if (toApiFailure(error).status === 404) await refresh();
        return false;
      }
      // La fiche encore à l'écran n'est pas redemandée ; si on y revient, elle le sera
      const key = queryKeys.business(workspaceId, name, 'item', id);
      await queryClient.invalidateQueries({ queryKey: key, refetchType: 'none' });
      await refresh(key);
      toast.success(t('common.deleted'));
      return true;
    },
  };
}
