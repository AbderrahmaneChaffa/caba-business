import { useQuery } from '@tanstack/react-query';
import { platformApi, queryKeys } from '../../services/api';

/** Réglages publics de la plateforme : inscriptions, contact du support. Lisibles sans compte. */
export const usePlatform = () =>
  useQuery({
    queryKey: queryKeys.platform('settings'),
    queryFn: platformApi.settings,
    // Un confort d'affichage : son absence n'empêche rien, inutile d'insister
    retry: false,
  });
