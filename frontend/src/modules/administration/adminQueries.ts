import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { adminApi, queryKeys, type ListParams } from '../../services/api';
import type {
  AdminPayment,
  AdminSubscription,
  AdminUser,
  AdminWorkspace,
  Paginated,
  PlatformLog,
} from '../../shared/types';

interface Lists {
  users: AdminUser;
  workspaces: AdminWorkspace;
  subscriptions: AdminSubscription;
  payments: AdminPayment;
  logs: PlatformLog;
}

/** Une page de liste. L'administration montre l'état du moment : elle relit à chaque ouverture. */
export const useAdminPage = <K extends keyof Lists>(list: K, params: ListParams) =>
  useQuery<Paginated<Lists[K]>>({
    queryKey: queryKeys.admin(list, params),
    queryFn: () =>
      (adminApi[list] as unknown as (params: ListParams) => Promise<Paginated<Lists[K]>>)(params),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

export const useAdminPlans = () =>
  useQuery({ queryKey: queryKeys.admin('plans'), queryFn: adminApi.plans });
