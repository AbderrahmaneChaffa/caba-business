import { useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { marketApi, queryKeys, type ListParams } from '../../services/api';
import { useI18n } from '../../shared/i18n/I18nProvider';

/** Prix et disponibilités bougent : une page rouverte après une minute se relit. */
const FRESH = 60_000;

export const useMarketHome = () =>
  useQuery({
    queryKey: queryKeys.market('home'),
    queryFn: marketApi.home,
    staleTime: FRESH,
  });

export const useOffers = (params: ListParams) =>
  useQuery({
    queryKey: queryKeys.market('offers', params),
    queryFn: () => marketApi.offers(params),
    placeholderData: keepPreviousData,
    staleTime: FRESH,
  });

export const useOffer = (slug: string) =>
  useQuery({
    queryKey: queryKeys.market('offer', slug),
    queryFn: () => marketApi.offer(slug),
    staleTime: FRESH,
  });

export const useShops = (params: ListParams) =>
  useQuery({
    queryKey: queryKeys.market('shops', params),
    queryFn: () => marketApi.shops(params),
    placeholderData: keepPreviousData,
    staleTime: FRESH,
  });

export const useShop = (slug: string) =>
  useQuery({
    queryKey: queryKeys.market('shop', slug),
    queryFn: () => marketApi.shop(slug),
    staleTime: FRESH,
  });

/** « Montre classique · Caba Market » : le titre d'un onglet ou d'un favori dit ce qu'il montre. */
export function useMarketTitle(title?: string) {
  const { t } = useI18n();
  const tagline = t('market.tagline');
  useEffect(() => {
    document.title = title ? `${title} · Caba Market` : `Caba Market · ${tagline}`;
  }, [title, tagline]);
}
