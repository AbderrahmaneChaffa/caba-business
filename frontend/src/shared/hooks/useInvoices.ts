import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { catalogApi, invoicesApi, queryKeys, type ListParams } from '../../services/api';
import { openBlob } from '../utils/openBlob';
import { useMutations, useWorkspaceId } from './useCatalog';
import { useErrorMessage } from './useErrorMessage';

export function useInvoicePage(params: ListParams) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'invoices', params),
    queryFn: () => invoicesApi.page(workspaceId, params),
    placeholderData: keepPreviousData,
  });
}

/** Rangées avec les clients : un paiement ou une vente les met à jour. */
export function useReceivables(page: number) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'customers', 'receivables', page),
    queryFn: () => invoicesApi.receivables(workspaceId, { page }),
    placeholderData: keepPreviousData,
  });
}

export function useInvoiceSettings() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'invoiceSettings'),
    queryFn: () => invoicesApi.settings(workspaceId),
  });
}

/** Écriture sur une facture ou un avoir, puis la vente concernée relue avec ses documents à jour. */
export function useInvoiceActions(saleId: string) {
  const { store, act } = useMutations('sales');
  const then =
    (action: (workspaceId: string) => Promise<unknown>) => async (workspaceId: string) => {
      await action(workspaceId);
      return catalogApi.sales.get(workspaceId, saleId);
    };
  return {
    /** Depuis un formulaire, qui affiche lui-même l'erreur. */
    store: (action: (workspaceId: string) => Promise<unknown>) => store(then(action)),
    act: (action: (workspaceId: string) => Promise<unknown>) => act(then(action)),
  };
}

/** Ouvre un PDF préparé par l'API. « opening » vaut son identifiant pendant la préparation. */
export function useOpenPdf() {
  const workspaceId = useWorkspaceId();
  const errorMessage = useErrorMessage();
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (id: string, load: (workspaceId: string) => Promise<Blob>) => {
    setOpening(id);
    try {
      openBlob(await load(workspaceId));
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
    setOpening(null);
  };
  return {
    opening,
    openInvoice: (id: string) => open(id, (ws) => invoicesApi.pdf(ws, id)),
    openDocument: (saleId: string, kind: 'quote' | 'delivery_note') =>
      open(kind, (ws) => invoicesApi.document(ws, saleId, kind)),
  };
}
