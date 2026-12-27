/** Page des prix d'un produit, ou d'une de ses variantes. */
export const priceLink = (productId: string, variantId?: string | null) =>
  `/profitability/prices/${productId}${variantId ? `?variant=${variantId}` : ''}`;
