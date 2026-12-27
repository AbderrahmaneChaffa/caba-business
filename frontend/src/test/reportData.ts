import type { ReportColumn, ReportInfo, ReportRow, ReportView } from '../shared/types';

export const REPORTS: ReportInfo[] = [
  {
    key: 'result',
    section: 'result',
    name: 'Résultat par mois',
    description: 'Ventes, coûts et bénéfice net, mois par mois.',
    groups: [{ key: 'month', label: 'Mois' }],
    has_period: true,
    requires: null,
  },
  {
    key: 'trips',
    section: 'result',
    name: 'Comparaison des voyages',
    description: 'Ce que chaque voyage a coûté et rapporté.',
    groups: [{ key: 'operation', label: 'Détail des opérations' }],
    has_period: false,
    requires: null,
  },
  {
    key: 'sales',
    section: 'activity',
    name: 'Ventes',
    description: 'Par mois, client, produit ou voyage. Retours déduits.',
    groups: [
      { key: 'month', label: 'Mois' },
      { key: 'customer', label: 'Client' },
      { key: 'product', label: 'Produit' },
      { key: 'operation', label: 'Détail des opérations' },
    ],
    has_period: true,
    requires: null,
  },
  {
    key: 'statement',
    section: 'situation',
    name: 'Relevé de compte client',
    description: 'Ventes, paiements et solde d’un client, à lui remettre.',
    groups: [{ key: 'operation', label: 'Détail des opérations' }],
    has_period: true,
    requires: 'customer',
  },
];

export const reportColumn = (
  key: string,
  type: ReportColumn['type'],
  label: string,
  opens: string | null = null
): ReportColumn => ({
  key,
  type,
  label,
  is_measure: !['text', 'date', 'month'].includes(type),
  opens,
});

const REVENUE = reportColumn('revenue', 'money', 'Ventes');
const PROFIT = reportColumn('profit', 'money', 'Bénéfice');

export const reportRow = (overrides: Partial<ReportRow> = {}): ReportRow => ({
  id: null,
  record: null,
  filter: {},
  values: {},
  ...overrides,
});

/** Réponse de GET /reports/{rapport}. */
export function reportView(
  key: string,
  {
    data,
    columns,
    ...report
  }: { data: ReportRow[]; columns: ReportColumn[] } & Partial<ReportView['report']>,
  totals: ReportView['totals'] = {}
): ReportView {
  const info = REPORTS.find((report) => report.key === key) ?? (REPORTS[0] as ReportInfo);
  return {
    data,
    columns,
    totals,
    report: { ...info, group: info.groups[0]?.key ?? '', filters: [], chart: [], ...report },
    meta: { current_page: 1, last_page: 1, per_page: 25, total: data.length },
  };
}

/** Les ventes de deux clients, puis celles d'une vente et d'un retour. */
export const salesByCustomer = () =>
  reportView(
    'sales',
    {
      group: 'customer',
      chart: ['revenue', 'profit'],
      columns: [
        reportColumn('label', 'text', 'Client'),
        reportColumn('operations', 'count', 'Opérations'),
        REVENUE,
        PROFIT,
      ],
      data: [
        reportRow({
          id: 'cus-1',
          filter: { customer: 'cus-1' },
          values: { label: 'Boutique Samir', operations: 3, revenue: '14550.125', profit: '475.5' },
        }),
        reportRow({
          filter: { customer: 'none' },
          values: { label: 'Sans client', operations: 1, revenue: '1950.000000', profit: '0' },
        }),
      ],
    },
    { operations: 4, revenue: '16500.125000', profit: '475.500000' }
  );

export const salesOfCustomer = () =>
  reportView(
    'sales',
    {
      group: 'operation',
      chart: ['revenue', 'profit'],
      filters: [{ key: 'customer', label: 'Client', value: 'cus-1', name: 'Boutique Samir' }],
      columns: [
        reportColumn('date', 'date', 'Date'),
        reportColumn('code', 'text', 'Code'),
        REVENUE,
        PROFIT,
      ],
      data: [
        reportRow({
          id: 'sale-1',
          record: { type: 'sale', id: 'sale-1' },
          values: { date: '2026-12-20', code: 'VTE-0001', revenue: '16550.125', profit: '1013' },
        }),
        reportRow({
          id: 'ret-1',
          record: { type: 'sale', id: 'sale-1' },
          values: { date: '2026-12-22', code: 'RET-0001', revenue: '-2000', profit: '-537.5' },
        }),
      ],
    },
    { revenue: '14550.125000', profit: '475.500000' }
  );

export const monthlyResult = () => {
  const month = (id: string, revenue: string, net_profit: string) =>
    reportRow({ id, filter: { month: id }, values: { label: id, revenue, net_profit } });
  return reportView(
    'result',
    {
      group: 'month',
      chart: ['revenue', 'net_profit'],
      columns: [
        reportColumn('label', 'month', 'Mois'),
        reportColumn('revenue', 'money', 'Ventes', 'sales'),
        reportColumn('net_profit', 'money', 'Bénéfice net'),
      ],
      data: [
        month('2026-09', '0.000000', '0.000000'),
        month('2026-10', '40000.000000', '9653.125000'),
        month('2026-11', '0.000000', '0.000000'),
        month('2026-12', '157450.000000', '-1200.000000'),
      ],
    },
    { revenue: '197450.000000', net_profit: '8453.125000' }
  );
};
