import { useQueries, useQuery } from '@tanstack/react-query';
import { queryKeys, salesApi } from '../../services/api';
import { useWorkspaceId } from './useCatalog';

/** Tous les clients, pour une liste déroulante. */
export function useCustomerOptions() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'customers', 'options'),
    queryFn: () => salesApi.customerOptions(workspaceId),
    enabled: workspaceId !== '',
  });
}

type SoldProduct = { product_id: string; variant_id: string };
const keyOf = ({ product_id, variant_id }: SoldProduct) => `${product_id}|${variant_id}`;

/** Stock, derniers prix et coûts des produits en cours de saisie, une seule demande par produit. */
export function useSaleHints(lines: SoldProduct[], customerId: string, warehouseId: string) {
  const workspaceId = useWorkspaceId();
  const products = [
    ...new Map(
      lines.filter(({ product_id }) => product_id).map((line) => [keyOf(line), line])
    ).values(),
  ];
  const results = useQueries({
    queries: products.map(({ product_id, variant_id }) => {
      const params = {
        product_id,
        variant_id: variant_id || undefined,
        customer_id: customerId || undefined,
        warehouse_id: warehouseId || undefined,
      };
      return {
        queryKey: queryKeys.business(workspaceId, 'sales', 'hint', params),
        queryFn: () => salesApi.hint(workspaceId, params),
      };
    }),
  });
  const known = new Map(products.map((line, index) => [keyOf(line), results[index]?.data]));
  return (line: SoldProduct) => known.get(keyOf(line));
}

export function useProductSales(productId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'sales', 'product', productId),
    queryFn: () => salesApi.ofProduct(workspaceId, productId),
  });
}
