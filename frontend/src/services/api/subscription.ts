import type {
  BillingCycle,
  Paginated,
  SubscriptionPayment,
  SubscriptionState,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

interface Data<T> {
  data: T;
}
export interface PlanChoice {
  plan_id: string;
  billing_cycle: BillingCycle;
}
export interface ProofPayload {
  file: File;
  reference: string | null;
  paid_on: string | null;
}

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;

/** Abonnement de l'espace. Les montants et les périodes viennent toujours de l'API. */
export const subscriptionApi = {
  show: async (workspaceId: string) =>
    (await apiClient.get<Data<SubscriptionState>>(url(workspaceId, 'subscription'))).data.data,
  /** Prépare le paiement d'une offre. */
  upgrade: async (workspaceId: string, choice: PlanChoice) =>
    (
      await apiClient.post<Data<SubscriptionPayment>>(
        url(workspaceId, 'subscription/upgrade'),
        choice
      )
    ).data.data,
  /** Offre moins chère, autre période ou arrêt, à la fin de la période en cours. */
  downgrade: (workspaceId: string, choice: PlanChoice) =>
    apiClient.post(url(workspaceId, 'subscription/downgrade'), choice),
  /** Renonce au changement prévu. */
  reactivate: (workspaceId: string) =>
    apiClient.post(url(workspaceId, 'subscription/reactivate'), {}),

  payments: async (workspaceId: string, params: ListParams) =>
    (
      await apiClient.get<Paginated<SubscriptionPayment>>(url(workspaceId, 'payments'), {
        params,
      })
    ).data,
  renew: (workspaceId: string) => apiClient.post(url(workspaceId, 'payments'), {}),
  sendProof: (workspaceId: string, paymentId: string, { file, ...details }: ProofPayload) => {
    const body = new FormData();
    body.append('file', file);
    Object.entries(details).forEach(([key, value]) => value && body.append(key, value));
    return apiClient.post(url(workspaceId, `payments/${paymentId}/proof`), body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    });
  },
  proof: async (workspaceId: string, paymentId: string) =>
    (
      await apiClient.get<Blob>(url(workspaceId, `payments/${paymentId}/proof`), {
        responseType: 'blob',
      })
    ).data,
  cancelPayment: (workspaceId: string, paymentId: string) =>
    apiClient.delete(url(workspaceId, `payments/${paymentId}`)),
};
