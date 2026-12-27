import { z } from 'zod';
import type { useI18n } from '../../shared/i18n/I18nProvider';
import {
  PRICE_BASES,
  type DraftLine,
  type Product,
  type PurchaseItem,
  type SaleItem,
} from '../../shared/types';
import { isZero, parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  isPercent,
  optionalNumber,
  optionalText,
  positiveNumber,
  textOrNull,
} from '../../shared/utils/forms';

type Translate = ReturnType<typeof useI18n>['t'];

/** Lignes d'un achat ou d'une vente, telles qu'on les saisit. */
export const lineSchema = (t: Translate) => {
  const required = z.string().min(1, t('validation.required'));
  return z
    .object({
      id: z.string().optional(),
      product_id: required,
      variant_id: z.string(),
      unit_id: required,
      quantity: positiveNumber(t),
      unit_price: required.refine((value) => parseDecimal(value) !== null, t('validation.number')),
      price_basis: z.enum(PRICE_BASES),
      discount: optionalNumber(t),
      discount_type: z.enum(['percent', 'amount']),
      notes: optionalText(t, 500),
      /** Dernier prix proposé par l'application, et pour quel article. Reste dans l'écran. */
      offer: z.object({ article: z.string(), price: z.string() }).optional(),
      /** Nom entendu ou lu par l'assistant, et produits qui y ressemblent. Reste dans l'écran. */
      heard: z
        .object({
          name: z.string(),
          candidates: z.custom<Product[]>(),
          /** Pièces annoncées dans un carton. */
          content: z.string(),
        })
        .optional(),
    })
    .refine(
      ({ discount, discount_type }) =>
        discount_type === 'amount' || !discount.trim() || isPercent(discount),
      { path: ['discount'], message: t('validation.percent') }
    );
};
export type LineValues = z.infer<ReturnType<typeof lineSchema>>;

export const NEW_LINE: LineValues = {
  id: undefined,
  product_id: '',
  variant_id: '',
  unit_id: '',
  quantity: '',
  unit_price: '',
  price_basis: 'unit',
  discount: '',
  discount_type: 'percent',
  notes: '',
};

/** Montant à remettre dans un champ facultatif : zéro s'affiche vide. */
export const amountOrEmpty = (value: string | null | undefined) =>
  value == null || isZero(value) ? '' : trimDecimal(value);

export const toLines = (items: (PurchaseItem | SaleItem)[] = []): LineValues[] =>
  items.map((item) => {
    const percent = !isZero(item.discount_percentage);
    return {
      id: item.id,
      product_id: item.product_id,
      variant_id: item.variant_id ?? '',
      unit_id: item.unit_id,
      quantity: trimDecimal(item.quantity),
      unit_price: trimDecimal(item.unit_price),
      price_basis: item.price_basis,
      discount: amountOrEmpty(percent ? item.discount_percentage : item.discount_amount),
      discount_type: percent || isZero(item.discount_amount) ? 'percent' : 'amount',
      notes: item.notes ?? '',
    };
  });

/** Lignes préparées par l'assistant. Ce qu'il n'a pas compris reste vide. */
export const draftLines = (items: DraftLine[]): LineValues[] =>
  items.map((item) => ({
    ...NEW_LINE,
    product_id: item.product?.id ?? '',
    variant_id: item.variant_id ?? '',
    unit_id: item.unit_id ?? '',
    quantity: item.quantity ?? '',
    unit_price: item.unit_price ?? '',
    price_basis: item.price_basis,
    ...(item.heard && {
      heard: {
        name: item.heard,
        candidates: item.candidates,
        content: item.pieces_per_unit ?? '',
      },
    }),
  }));

/** Fiches des produits présents dans des lignes, par identifiant. */
export const productsOf = (items: { product?: Product | null }[] = []): Record<string, Product> =>
  Object.fromEntries(items.flatMap(({ product }) => (product ? [[product.id, product]] : [])));

export const linePayload = (line: LineValues) => ({
  ...(line.id && { id: line.id }),
  product_id: line.product_id,
  variant_id: textOrNull(line.variant_id),
  unit_id: line.unit_id,
  quantity: decimalOrNull(line.quantity),
  unit_price: decimalOrNull(line.unit_price),
  price_basis: line.price_basis,
  // Une seule des deux formes de remise
  [line.discount_type === 'percent' ? 'discount_percentage' : 'discount_amount']:
    decimalOrNull(line.discount) ?? '0',
  notes: textOrNull(line.notes),
});
