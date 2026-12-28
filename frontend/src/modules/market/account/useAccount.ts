import { useEffect } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { marketAccountApi, queryKeys, type ListParams } from '../../../services/api';
import { useAuth } from '../../../services/auth/AuthContext';
import type { SavedAddress } from '../../../shared/types';
import { useWilaya } from '../useWilaya';

/** Même limite que l'API. */
export const MAX_ADDRESSES = 10;

/** Le compte fait partie de la clé : après une déconnexion, rien du précédent ne peut s'afficher. */
const accountKey = (userId: string | undefined, ...parts: unknown[]) =>
  queryKeys.market('account', userId, ...parts);

export function useMyOrders(params: ListParams) {
  const { user, isVerified } = useAuth();
  return useQuery({
    queryKey: accountKey(user?.id, 'orders', params),
    queryFn: () => marketAccountApi.orders(params),
    placeholderData: keepPreviousData,
    enabled: isVerified,
    staleTime: 15_000,
  });
}

/** Adresses enregistrées, l'habituelle en premier. Sans compte confirmé, rien n'est demandé. */
export function useAddresses() {
  const { user, isVerified } = useAuth();
  return useQuery({
    queryKey: accountKey(user?.id, 'addresses'),
    queryFn: marketAccountApi.addresses,
    enabled: isVerified,
    staleTime: 5 * 60_000,
  });
}

/** Tant qu'aucune wilaya n'est choisie sur cet appareil, celle de l'adresse habituelle chiffre la livraison. */
export function useUsualWilaya() {
  const { wilaya, setWilaya } = useWilaya();
  const usual = useAddresses().data?.[0];
  useEffect(() => {
    if (!wilaya && usual) setWilaya(String(usual.wilaya));
  }, [wilaya, usual, setWilaya]);
}

export function useAccountCache() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return {
    setAddresses: (addresses: SavedAddress[]) =>
      queryClient.setQueryData(accountKey(user?.id, 'addresses'), addresses),
    refreshAddresses: () =>
      queryClient.invalidateQueries({ queryKey: accountKey(user?.id, 'addresses') }),
    refreshOrders: () =>
      queryClient.invalidateQueries({ queryKey: accountKey(user?.id, 'orders') }),
  };
}
