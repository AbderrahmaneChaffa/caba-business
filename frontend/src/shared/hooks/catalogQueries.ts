import { catalogApi, queryKeys } from '../../services/api';
import { kept } from '../../services/offline/kept';

/** Listes dont une saisie a besoin. La dernière lue reste sur un appareil personnel, pour travailler sans connexion. */

export type Resource =
  | 'currencies'
  | 'units'
  | 'categories'
  | 'expenseCategories'
  | 'exchangeRates'
  | 'suppliers'
  | 'products'
  | 'trips'
  | 'currencyExchanges'
  | 'paymentMethods'
  | 'purchases'
  | 'expenses'
  | 'customers'
  | 'sales';
export type Item<R extends Resource> = Awaited<ReturnType<(typeof catalogApi)[R]['get']>>;

export const allQuery = <R extends Resource>(workspaceId: string, name: R) =>
  kept(
    queryKeys.business(workspaceId, name, 'all'),
    () => catalogApi[name].all(workspaceId) as Promise<Item<R>[]>
  );

/** Null sans la permission de les consulter. */
export const suppliersQuery = (workspaceId: string, allowed: boolean) =>
  kept(queryKeys.business(workspaceId, 'suppliers', 'options', allowed), async () =>
    allowed ? catalogApi.supplierOptions(workspaceId) : null
  );

export const tripsQuery = (workspaceId: string, allowed: boolean) =>
  kept(queryKeys.business(workspaceId, 'trips', 'options', allowed), async () =>
    allowed ? catalogApi.tripOptions(workspaceId) : []
  );

/** Sans connexion, la recherche d'un produit se fait parmi ceux-ci. */
export const recentProductsQuery = (workspaceId: string) =>
  kept(queryKeys.business(workspaceId, 'products', 'recent'), () =>
    catalogApi.recentProducts(workspaceId)
  );
