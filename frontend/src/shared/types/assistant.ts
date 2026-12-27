import type { Product } from './catalog';

/** Ce que l'offre comprend : phrases écrites, dictée, photos. */
export type AssistantUse = 'text' | 'voice' | 'document';

export interface AssistantStatus {
  /** Faux : service non configuré ou coupé par l'administration. */
  available: boolean;
  /** Entreprise qui reçoit les phrases et les photos. */
  provider: string;
  features: Record<AssistantUse, boolean>;
  used: number;
  /** Null : illimité. */
  maximum: number | null;
}

export interface AssistantUsage {
  used: number;
  maximum: number | null;
  people: { id: string; name: string | null; count: number; failed: number; tokens: number }[];
}

/** Nom entendu ou lu, et ce qui lui ressemble parmi les fiches de l'espace. */
export interface Heard {
  heard: string | null;
  match: { id: string; name: string } | null;
  candidates: { id: string; name: string }[];
}

export interface DraftLine {
  heard: string | null;
  candidates: Product[];
  product: Product | null;
  variant_id: string | null;
  unit_id: string | null;
  /** Contenu annoncé d'un carton, utile seulement pour créer le produit. */
  pieces_per_unit: string | null;
  quantity: string | null;
  unit_price: string | null;
  price_basis: 'unit' | 'base' | 'total';
}

interface DraftCharges {
  discount_amount: string | null;
  shipping_cost: string | null;
  tax_amount: string | null;
}

export interface PurchaseDraft extends DraftCharges {
  supplier: Heard;
  trip: Heard;
  order_date: string | null;
  expected_date: string | null;
  currency_id: string | null;
  exchange_rate: string | null;
  supplier_invoice_number: string | null;
  items: DraftLine[];
}

export interface ExpenseDraft {
  expense_category_id: string | null;
  expense_date: string | null;
  amount: string | null;
  currency_id: string | null;
  exchange_rate: string | null;
  vendor: string | null;
  vendor_invoice_number: string | null;
  trip: Heard;
}

export interface SaleDraft extends DraftCharges {
  customer: Heard;
  sale_date: string | null;
  due_date: string | null;
  items: DraftLine[];
  received: 'full' | 'part' | 'none' | null;
  received_amount: string | null;
}

export interface Drafts {
  purchase: PurchaseDraft;
  expense: ExpenseDraft;
  sale: SaleDraft;
}
export type DraftKind = keyof Drafts;

/** Ce que la personne doit regarder de plus près. */
export type DraftNotice =
  | { code: 'unit_unusable'; name: string; unit: string }
  | { code: 'packaging_differs'; name: string; unit: string; said: string; known: string }
  | { code: 'total_differs'; said: string; known: string }
  | {
      code: 'duplicate' | 'duplicate_file';
      label: string;
      page: 'purchases' | 'expenses';
      id: string;
    }
  | { code: 'future_date'; date: string }
  | { code: 'sale_currency'; currency: string }
  | { code: 'centimes' };

export type PreparedDraft = {
  [K in DraftKind]: { kind: K; allowed: true; draft: Drafts[K]; notices: DraftNotice[] };
}[DraftKind];

/** Question reconnue. L'application répond avec ses propres chiffres. */
export type AssistantQuestion =
  | {
      kind: 'question';
      allowed: true;
      topic: 'customer_balance' | 'product_stock' | 'product_price' | 'trip_result';
      subject: Heard;
    }
  | { kind: 'question'; allowed: true; topic: 'profit' | 'expenses'; from: string; to: string };

export type AssistantAnswer =
  | { kind: 'other' }
  | { kind: DraftKind | 'question'; allowed: false }
  | PreparedDraft
  | AssistantQuestion;
