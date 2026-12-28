import type { Expense, Purchase } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import type { OfflineDraft } from '../../services/offline/store';

/** Ce qu'une personne reconnaît : un intitulé et sa valeur, déjà lisible. */
export type Facts = [label: string, value: string][];

/** Noms des fiches que la saisie désigne par leur identifiant. */
export interface Names {
  supplier: (id: string) => string;
  trip: (id: string) => string;
  category: (id: string) => string;
  currency: (id: string) => string;
  /** Intitulé d'un champ dans la langue de l'interface. */
  label: (field: Field) => string;
  day: (date: string) => string;
  yes: string;
  no: string;
}
export type Field =
  | 'supplier'
  | 'category'
  | 'date'
  | 'expected'
  | 'amount'
  | 'line'
  | 'charges'
  | 'trip'
  | 'purchase'
  | 'vendor'
  | 'reference'
  | 'estimated'
  | 'notes';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const number = (value: unknown) => trimDecimal(text(value) || null);

interface Line {
  product_id: string;
  quantity: string;
  unit_price: string;
}

/** Saisie gardée sur l'appareil, dans les mêmes termes que l'opération enregistrée. */
export function draftFacts({ kind, payload, products }: OfflineDraft, names: Names): Facts {
  const id = (field: string, name: (id: string) => string) => {
    const value = text(payload[field]);
    return value && name(value);
  };
  if (kind === 'expense') {
    return [
      [names.label('category'), id('expense_category_id', names.category)],
      [names.label('date'), names.day(text(payload.expense_date))],
      [names.label('amount'), `${number(payload.amount)} ${id('currency_id', names.currency)}`],
      [names.label('trip'), id('trip_id', names.trip)],
      [names.label('vendor'), text(payload.vendor)],
      [names.label('reference'), text(payload.vendor_invoice_number)],
      [names.label('estimated'), payload.is_estimated ? names.yes : names.no],
      [names.label('notes'), text(payload.notes)],
    ];
  }
  const items = payload.items as Line[];
  return [
    [names.label('supplier'), id('supplier_id', names.supplier)],
    [names.label('date'), names.day(text(payload.order_date))],
    [
      names.label('expected'),
      text(payload.expected_date) && names.day(text(payload.expected_date)),
    ],
    [names.label('trip'), id('trip_id', names.trip)],
    ...items.map((line, index): Facts[number] => [
      `${names.label('line')} ${index + 1}`,
      lineText(
        products.find((product) => product.id === line.product_id)?.name ?? '',
        line,
        id('currency_id', names.currency)
      ),
    ]),
    [names.label('charges'), charges(payload)],
    [names.label('reference'), text(payload.supplier_invoice_number)],
    [names.label('notes'), text(payload.notes)],
  ];
}

export function recordFacts(record: Purchase | Expense, names: Names): Facts {
  if ('expense_date' in record) {
    return [
      [names.label('category'), names.category(record.expense_category_id)],
      [names.label('date'), names.day(record.expense_date)],
      [names.label('amount'), `${trimDecimal(record.amount)} ${record.currency.code}`],
      [names.label('trip'), record.trip?.name ?? ''],
      [names.label('vendor'), text(record.vendor)],
      [names.label('reference'), text(record.vendor_invoice_number)],
      [names.label('estimated'), record.is_estimated ? names.yes : names.no],
      [names.label('notes'), text(record.notes)],
    ];
  }
  return [
    [names.label('supplier'), record.supplier.name],
    [names.label('date'), names.day(record.order_date)],
    [names.label('expected'), record.expected_date ? names.day(record.expected_date) : ''],
    [names.label('trip'), record.trip?.name ?? ''],
    ...(record.items ?? []).map((item, index): Facts[number] => [
      `${names.label('line')} ${index + 1}`,
      lineText(item.product?.name ?? '', item, record.currency.code),
    ]),
    [names.label('charges'), charges({ ...record })],
    [names.label('reference'), text(record.supplier_invoice_number)],
    [names.label('notes'), text(record.notes)],
  ];
}

const lineText = (product: string, line: Omit<Line, 'product_id'>, currency: string) =>
  `${product} : ${number(line.quantity)} × ${number(line.unit_price)} ${currency}`;

/** Remise, transport, taxe et autres frais, dans cet ordre. */
const charges = (of: Record<string, unknown>) =>
  ['discount_amount', 'shipping_cost', 'tax_amount', 'other_charges']
    .map((field) => number(of[field]) || '0')
    .join(' / ');

export interface Difference {
  label: string;
  server: string;
  device: string;
}

/** Lignes qui ne disent pas la même chose des deux côtés, y compris celles présentes d'un seul. */
export function differences(server: Facts, device: Facts): Difference[] {
  const labels = [...new Set([...server, ...device].map(([label]) => label))];
  const find = (facts: Facts, label: string) => facts.find(([name]) => name === label)?.[1] ?? '';
  return labels
    .map((label) => ({ label, server: find(server, label), device: find(device, label) }))
    .filter((row) => row.server !== row.device);
}
