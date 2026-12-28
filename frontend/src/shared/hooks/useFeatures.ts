import type { FeatureId, FeatureState } from '../types';
import { usePlatform } from './usePlatform';

/** États des fonctions annoncées, décidés par le serveur (config/features.php). Indéfini : pas encore connus. */
export const useFeatures = (): Partial<Record<FeatureId, FeatureState>> =>
  usePlatform().data?.features ?? {};

/** Vrai seulement quand le serveur l'a dit : une fonction ouverte ne passe jamais pour « à venir ». */
export const useIsComingSoon = (feature: FeatureId) => useFeatures()[feature] === 'coming_soon';
