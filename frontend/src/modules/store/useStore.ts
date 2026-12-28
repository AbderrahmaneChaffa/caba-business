import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  listingsApi,
  photosApi,
  queryKeys,
  storeApi,
  toApiFailure,
  type ListParams,
} from '../../services/api';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import type { ProductPhoto, StoreState } from '../../shared/types';

const useKeys = () => {
  const workspaceId = useWorkspaceId();
  return {
    workspaceId,
    store: queryKeys.business(workspaceId, 'store'),
    listings: queryKeys.business(workspaceId, 'listings'),
    photos: (productId: string) => queryKeys.business(workspaceId, 'photos', productId),
  };
};

export function useStore() {
  const { workspaceId, store } = useKeys();
  return useQuery({ queryKey: store, queryFn: () => storeApi.get(workspaceId) });
}

/** Chaque écriture renvoie la boutique à jour. */
export function useStoreActions() {
  const { workspaceId, store, listings } = useKeys();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const write = async (action: (workspaceId: string) => Promise<StoreState>) => {
    const state = await action(workspaceId);
    queryClient.setQueryData(store, state);
    // Un autre dépôt, une fermeture : la quantité et la visibilité des annonces en dépendent
    await queryClient.invalidateQueries({ queryKey: listings });
    return state;
  };
  return {
    write,
    /** Renvoie faux, avec l'explication affichée, si l'API refuse. */
    act: async (action: (workspaceId: string) => Promise<StoreState>) => {
      try {
        await write(action);
        return true;
      } catch (error) {
        toast.error(toApiFailure(error).fields.file ?? errorMessage(error), { duration: 8000 });
        await queryClient.invalidateQueries({ queryKey: store });
        return false;
      }
    },
  };
}

export function useListings(params: ListParams) {
  const { workspaceId, listings } = useKeys();
  return useQuery({
    queryKey: [...listings, 'page', params],
    queryFn: () => listingsApi.page(workspaceId, params),
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId ? keepPreviousData(previous) : undefined,
  });
}

export function useListing(id: string | undefined) {
  const { workspaceId, listings } = useKeys();
  return useQuery({
    queryKey: [...listings, 'item', id],
    queryFn: () => listingsApi.get(workspaceId, id ?? ''),
    enabled: id !== undefined,
  });
}

export function useProductListing(productId: string | undefined) {
  const { workspaceId, listings } = useKeys();
  return useQuery({
    queryKey: [...listings, 'product', productId],
    queryFn: () => listingsApi.ofProduct(workspaceId, productId ?? ''),
    enabled: productId !== undefined,
  });
}

/** Produits qui n'ont pas encore d'annonce. */
export function useCandidates(search: string) {
  const { workspaceId, listings } = useKeys();
  return useQuery({
    queryKey: [...listings, 'candidates', search],
    queryFn: () => listingsApi.candidates(workspaceId, search),
    placeholderData: keepPreviousData,
  });
}

export function useListingActions() {
  const { workspaceId, listings, store } = useKeys();
  const queryClient = useQueryClient();
  return async <T>(action: (workspaceId: string) => Promise<T>) => {
    const result = await action(workspaceId);
    await Promise.all(
      [listings, store].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );
    return result;
  };
}

export function usePhotos(productId: string) {
  const { workspaceId, photos } = useKeys();
  return useQuery({
    queryKey: photos(productId),
    queryFn: () => photosApi.list(workspaceId, productId),
  });
}

export function usePhotoActions(productId: string) {
  const { workspaceId, photos, listings } = useKeys();
  const queryClient = useQueryClient();
  return async (action: (workspaceId: string) => Promise<ProductPhoto[]>) => {
    queryClient.setQueryData(photos(productId), await action(workspaceId));
    // « Il manque une photo » disparaît de l'annonce
    await queryClient.invalidateQueries({ queryKey: listings });
  };
}
