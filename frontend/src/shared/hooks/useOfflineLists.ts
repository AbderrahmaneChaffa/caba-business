import { useQueries, useQuery } from '@tanstack/react-query';
import { recall } from '../../services/offline/kept';
import { useAuthStore } from '../../store/authStore';
import { allQuery, recentProductsQuery, suppliersQuery, tripsQuery } from './catalogQueries';
import { useWorkspaceId } from './useCatalog';
import { usePermissions } from './usePermissions';

/**
 * Tient à jour, sur un appareil personnel, les listes nécessaires à la saisie d'un achat ou d'une dépense
 * sans connexion.
 */
export function useOfflineLists() {
  const isPersonal = useAuthStore((state) => state.remember);
  const workspaceId = useWorkspaceId();
  const can = usePermissions();
  const buys = can('create_purchases');
  const spends = can('create_expenses');

  const queries =
    isPersonal && workspaceId && (buys || spends)
      ? [
          allQuery(workspaceId, 'currencies'),
          tripsQuery(workspaceId, can('view_trips')),
          ...(spends ? [allQuery(workspaceId, 'expenseCategories')] : []),
          ...(buys
            ? [
                allQuery(workspaceId, 'units'),
                suppliersQuery(workspaceId, can('view_suppliers')),
                recentProductsQuery(workspaceId),
              ]
            : []),
        ]
      : [];
  const readAt = useQueries({
    queries: queries.map(({ queryKey, networkMode, queryFn }) => ({
      queryKey,
      networkMode,
      queryFn: queryFn as () => Promise<unknown>,
    })),
    combine: (results) => results.map(({ dataUpdatedAt }) => dataUpdatedAt).join(),
  });

  const { data: keptAt } = useQuery({
    queryKey: ['offline', 'keptAt', workspaceId, readAt],
    networkMode: 'always',
    gcTime: 0,
    enabled: queries.length > 0,
    queryFn: async () => {
      const saved = await Promise.all(queries.map(({ queryKey }) => recall(queryKey)));
      const dates = saved.flatMap((answer) => (answer ? [answer.savedAt] : []));
      return dates.length === queries.length ? Math.min(...dates) : null;
    },
  });

  return {
    /** Vrai si la personne a coché « Se souvenir de moi » : l'appareil est le sien. */
    isPersonal,
    /** Date de la plus ancienne des listes gardées ; null s'il en manque une. */
    keptAt: keptAt ?? null,
  };
}
