import { OPEN_MODULES } from '../../shared/navigation';
import type { Dates } from '../../shared/hooks/usePeriod';
import type { Permission } from '../../shared/hooks/usePermissions';
import type { ReportInfo, ReportRow } from '../../shared/types';

/** Présentations qui ne regroupent rien. */
export const DETAILS = ['operation', 'line'];

/** Critères acceptés par un rapport. Le mois passe par la période. */
export const dimensionsOf = ({ groups, requires }: ReportInfo) => [
  ...groups.map(({ key }) => key).filter((key) => key !== 'month' && !DETAILS.includes(key)),
  ...(requires ? [requires] : []),
];

const RECORDS: Record<string, { module: string; path: (id: string) => string }> = {
  sale: { module: '/sales', path: (id) => `/sales/${id}` },
  purchase: { module: '/purchases', path: (id) => `/purchases/${id}` },
  expense: { module: '/expenses', path: (id) => `/expenses/${id}` },
  trip: { module: '/trips', path: (id) => `/trips/${id}` },
  product: { module: '/products', path: (id) => `/products/${id}` },
  customer: { module: '/customers', path: (id) => `/customers/${id}` },
  supplier: { module: '/suppliers', path: (id) => `/suppliers/${id}` },
  stock: { module: '/inventory', path: (id) => `/inventory/${id}` },
  exchange: { module: '/currency-exchange', path: () => '/currency-exchange' },
};

/** Fiche d'une opération, si le membre peut l'ouvrir. */
export function recordPath(
  record: ReportRow['record'],
  can: (...permissions: Permission[]) => boolean
): string | null {
  const target = record && RECORDS[record.type];
  if (!target) return null;
  const permissions = OPEN_MODULES.find(({ href }) => href === target.module)?.permissions ?? [];
  return can(...permissions) ? target.path(record.id) : null;
}

type Search = Record<string, string | undefined>;

export function reportPath(report: string, search: Search = {}) {
  const query = new URLSearchParams(
    Object.entries(search).filter((entry): entry is [string, string] => Boolean(entry[1]))
  ).toString();
  return `/reports/${report}${query && `?${query}`}`;
}

/** Dates d'un mois, sans sortir de la période affichée. */
export function monthDates(month: string, { from, to }: Dates): Dates {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const [first, last] = [
    `${month}-01`,
    new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10),
  ];
  return { from: first > from ? first : from, to: last < to ? last : to };
}

/** Le détail de ce que regroupe une ligne : mêmes critères et même période, plus ceux de la ligne. */
export function detailSearch(filter: ReportRow['filter'], current: Search, dates: Dates): Search {
  const { month, ...dimensions } = filter;
  return {
    ...current,
    ...dimensions,
    ...(month && { period: 'custom', ...monthDates(month, dates) }),
    group: 'operation',
  };
}
