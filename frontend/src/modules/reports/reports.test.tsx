import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../../services/api';
import { axisTicks, barSpan, monthsBetween } from '../../shared/components/charts/scale';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makeDashboard,
  makeWorkspace,
  type FakeRequest,
} from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import {
  REPORTS,
  monthlyResult,
  reportRow,
  reportView,
  reportColumn,
  salesByCustomer,
  salesOfCustomer,
} from '../../test/reportData';
import { monthDates } from './reportLinks';
import { trendMonths } from './trendMonths';

const WS = '/workspaces/ws-1';
const READS = ['view_reports', 'view_sales'];
const EXPORTS = [...READS, 'export_reports'];

const routes = (permissions = EXPORTS): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/reports`]: { body: { data: REPORTS } },
  [`GET ${WS}/reports/sales`]: ({ params }: FakeRequest) => ({
    body: params.group === 'operation' ? salesOfCustomer() : salesByCustomer(),
  }),
  [`GET ${WS}/reports/result`]: { body: monthlyResult() },
});
const search = () => Object.fromEntries(new URLSearchParams(window.location.search));

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('dessin', () => {
  it('gradue en nombres ronds, zéro compris, même avec des pertes', () => {
    expect(axisTicks([40000, 157450])).toEqual([0, 50000, 100000, 150000, 200000]);
    expect(axisTicks([157450, -1200])).toEqual([-50000, 0, 50000, 100000, 150000, 200000]);
    expect(axisTicks([0.3, 0.8]).at(-1)).toBeCloseTo(0.8);
    expect(axisTicks([0, 0])).toEqual([0]);
  });

  it('part toujours de zéro', () => {
    expect(barSpan(50, 0, 100)).toEqual({ start: 0, size: 50 });
    expect(barSpan(-25, -50, 50)).toEqual({ start: 25, size: 25 });
    expect(barSpan(0, 0, 0)).toEqual({ start: 0, size: 0 });
  });

  it('complète les mois où rien ne s’est passé, sans inventer l’avenir', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    const rows = ['2026-08', '2026-10'].map((id, index) =>
      reportRow({ id, values: { revenue: index ? '10' : '0' } })
    );
    // Le premier mois est vide : le dessin commence au suivant et va jusqu'au mois en cours
    expect(trendMonths(rows, ['revenue'], '2100-12', '2026-12')).toEqual([
      { month: '2026-10', values: ['10'] },
      { month: '2026-11', values: ['0'] },
      { month: '2026-12', values: ['0'] },
    ]);
    expect(trendMonths([], ['revenue'], '2026-12', '2026-12')).toEqual([]);
  });

  it('ouvre un mois sans dépasser la période affichée', () => {
    expect(monthDates('2028-02', { from: '2000-01-01', to: '2100-12-31' })).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(monthDates('2026-12', { from: '2026-12-10', to: '2026-12-27' })).toEqual({
      from: '2026-12-10',
      to: '2026-12-27',
    });
  });
});

describe('rapports', () => {
  it('range les rapports permis et propose de tout récupérer', async () => {
    fakeApi(routes());
    const { user } = renderApp('/reports');
    const earned = await screen.findByRole('region', { name: 'Ce que vous gagnez' });
    expect(within(earned).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Tout exporter' })).toBeInTheDocument();
    // Aucun titre pour une rubrique vide
    expect(screen.queryByText('Vos fichiers')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Relevé de compte client' }));
    expect(currentPath()).toBe('/reports/statement');
  });

  it('ouvre un total sur ses opérations, avec les mêmes critères', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/reports/sales?group=customer&period=lastYear');
    const table = await screen.findByRole('table');
    const row = within(table).getByRole('row', { name: /Boutique Samir/ });
    expect(row).toHaveTextContent('14 550,12 DA');
    // Le même montant à la même place dans le graphique
    const chart = screen.getByRole('list', { name: 'Par client' });
    expect(within(chart).getByText('Boutique Samir').closest('li')).toHaveTextContent(
      'Ventes 14 550,12 DABénéfice 475,50 DA'
    );
    expect(within(table).getByRole('row', { name: /Total/ })).toHaveTextContent('16 500,12 DA');

    await user.click(within(row).getByRole('link', { name: 'Boutique Samir' }));
    const sale = await screen.findByRole('link', { name: 'VTE-0001' });
    expect(sale).toHaveAttribute('href', '/sales/sale-1');
    expect(search()).toEqual({ group: 'operation', period: 'lastYear', customer: 'cus-1' });
    const asked = api.to(`GET ${WS}/reports/sales`).at(-1)?.params;
    expect(asked).toMatchObject({ customer: 'cus-1', group: 'operation' });
    expect(String(asked?.from)).toMatch(/-01-01$/);
    expect(screen.getByRole('row', { name: /Total/ })).toHaveTextContent('14 550,12 DA');
    // Un retour se lit en négatif ; seule la perte de bénéfice est signalée
    const back = screen.getByRole('row', { name: /RET-0001/ });
    expect(within(back).getByText(/-2 000 DA/)).not.toHaveClass('text-loss-700');
    expect(within(back).getByText(/-537,50 DA/)).toHaveClass('text-loss-700');

    await user.click(
      screen.getByRole('button', { name: 'Retirer le filtre Client : Boutique Samir' })
    );
    await waitFor(() => expect(search()).toEqual({ group: 'operation', period: 'lastYear' }));
  });

  it('trie par le titre d’une colonne, du plus grand au plus petit', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/reports/sales?group=customer');
    const sorts = () => api.to(`GET ${WS}/reports/sales`).map(({ params }) => params.sort);
    const heading = (name: string) => screen.findByRole('columnheader', { name });

    await user.click(within(await heading('Bénéfice')).getByRole('button'));
    await waitFor(() => expect(sorts().at(-1)).toBe('-profit'));
    expect(await heading('Bénéfice')).toHaveAttribute('aria-sort', 'descending');
    await user.click(within(await heading('Bénéfice')).getByRole('button'));
    await waitFor(() => expect(sorts().at(-1)).toBe('profit'));
    // Un nom commence par A
    await user.click(within(await heading('Client')).getByRole('button'));
    await waitFor(() => expect(sorts().at(-1)).toBe('label'));
    // Une autre présentation n'a pas forcément cette colonne
    await user.selectOptions(screen.getByRole('combobox', { name: 'Présentation' }), 'product');
    await waitFor(() => expect(search()).toEqual({ group: 'product' }));
  });

  it('mène d’un chiffre du résultat au rapport qui le détaille', async () => {
    fakeApi(routes());
    const { user } = renderApp('/reports/result?period=custom&from=2026-09-15&to=2026-12-27');
    const table = await screen.findByRole('table');
    // Septembre et novembre n'ont rien à dire
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    const december = within(table).getByRole('row', { name: /décembre 2026/ });
    expect(within(december).getByRole('link', { name: /^157\s450 DA$/ })).toHaveAttribute(
      'href',
      '/reports/sales?period=custom&from=2026-12-01&to=2026-12-27&group=operation'
    );
    expect(within(december).getByText('-1 200 DA')).toHaveClass('text-loss-700');
    const total = within(table).getByRole('row', { name: /Total/ });
    expect(within(total).getByRole('link', { name: /^197\s450 DA$/ })).toHaveAttribute(
      'href',
      '/reports/sales?period=custom&from=2026-09-15&to=2026-12-27&group=operation'
    );
    // Le graphique se lit aussi au clavier
    screen.getByRole('img', { name: /Mois par mois/ }).focus();
    await user.keyboard('{ArrowLeft}');
    expect(await screen.findByText('novembre 2026 : Ventes 0, Bénéfice net 0')).toBeInTheDocument();
  });

  it('refuse des dates trop longues pour le résultat, mais remonte au début ailleurs', async () => {
    const api = fakeApi(routes());
    const { unmount } = renderApp('/reports/result?period=all');
    const period = await screen.findByRole('combobox', { name: 'Période' });
    expect(within(period).queryByText('Depuis le début')).not.toBeInTheDocument();
    unmount();

    const { user } = renderApp('/reports/sales');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Période' }), 'all');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/reports/sales`).at(-1)?.params).toMatchObject({
        from: '2000-01-01',
        to: '2100-12-31',
      })
    );
    // Choisir ses dates repart d'une période lisible
    await user.selectOptions(screen.getByRole('combobox', { name: 'Période' }), 'custom');
    expect(screen.getByLabelText('Au')).not.toHaveValue('2100-12-31');
  });

  it('demande un client pour son relevé, puis garde l’ordre des opérations', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/customers/options`]: {
        body: { data: [{ id: 'cus-1', name: 'Boutique Samir', code: 'C-1', is_active: true }] },
      },
      [`GET ${WS}/reports/statement`]: {
        body: reportView(
          'statement',
          {
            group: 'operation',
            columns: [
              reportColumn('date', 'date', 'Date'),
              reportColumn('code', 'text', 'Code'),
              reportColumn('balance', 'money', 'Solde'),
            ],
            data: [
              reportRow({
                id: 'sale-1',
                record: { type: 'sale', id: 'sale-1' },
                values: { date: '2026-12-20', code: 'VTE-0001', balance: '5000' },
              }),
            ],
          },
          { balance: '5000' }
        ),
      },
    });
    const { user } = renderApp('/reports/statement');
    expect(await screen.findByText(/Son relevé montre ses achats/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'PDF' })).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/reports/statement`)).toHaveLength(0);

    await screen.findByRole('option', { name: 'Boutique Samir' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Client' }), 'cus-1');
    expect(await screen.findByRole('row', { name: /VTE-0001/ })).toHaveTextContent('5 000 DA');
    expect(screen.getByRole('columnheader', { name: 'Solde' })).not.toContainElement(
      screen.queryByRole('button', { name: 'Solde' })
    );
  });

  it('explique un rapport vide, inconnu ou refusé', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/reports/sales`]: { body: reportView('sales', { columns: [], data: [] }) },
    });
    const { unmount } = renderApp('/reports/sales');
    expect(await screen.findByText('Rien à afficher')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excel' })).toBeDisabled();
    unmount();
    const { unmount: leave } = renderApp('/reports/inconnu');
    expect(await screen.findByText(/Ce rapport n’existe pas/)).toBeInTheDocument();
    leave();

    queryClient.clear();
    const api = fakeApi(routes(['view_sales']));
    renderApp('/reports');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(api.to(`GET ${WS}/reports`)).toHaveLength(0);
  });
});

describe('exports', () => {
  const click = vi.fn();
  beforeEach(() => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      click(this.download, this.target);
    });
    URL.createObjectURL = vi.fn(() => 'blob:rapport');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    click.mockReset();
  });

  it('télécharge un classeur et ouvre un PDF, avec les critères affichés', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/reports/sales/export`]: { body: new Blob(['contenu']) },
    });
    const { user } = renderApp('/reports/sales?group=customer&sort=-profit&page=2');
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Excel' }));
    await waitFor(() => expect(click).toHaveBeenCalledWith('Ventes.xlsx', ''));
    await user.click(screen.getByRole('button', { name: 'PDF' }));
    await waitFor(() => expect(click).toHaveBeenLastCalledWith('', '_blank'));
    const [first] = api.to(`GET ${WS}/reports/sales/export`);
    expect(first?.params).toMatchObject({ format: 'xlsx', group: 'customer', sort: '-profit' });
    expect(first?.params).not.toHaveProperty('page');
  });

  it('dit pourquoi un fichier est refusé', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/reports/sales/export`]: apiError(422, 'REPORT_TOO_LONG'),
    });
    const { user } = renderApp('/reports/sales?group=customer');
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'PDF' }));
    expect(await screen.findByText(/Ce fichier serait trop long/)).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
  });

  it('ne propose aucun export sans la permission', async () => {
    fakeApi(routes(READS));
    const { unmount } = renderApp('/reports/sales?group=customer');
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Excel' })).not.toBeInTheDocument();
    unmount();
    renderApp('/reports');
    await screen.findByText(/Retours déduits/);
    expect(screen.queryByRole('button', { name: 'Tout exporter' })).not.toBeInTheDocument();
  });
});

describe('tableau de bord', () => {
  const dashboard = {
    [`GET ${WS}/dashboard`]: {
      body: makeDashboard({
        overview: {
          revenue: { count: 4, total: '197450.000000' },
          receivable: { count: 0, total: '0.000000' },
          purchases: { count: 0, total: '0.000000' },
          expenses: { count: 0, total: '0.000000' },
          margin: null,
        },
      }),
    },
  };

  it('montre l’évolution et ouvre le rapport derrière chaque chiffre', async () => {
    const api = fakeApi({
      ...routes([...READS, 'manage_profitability', 'manage_landed_costs']),
      ...dashboard,
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('link', { name: /^197\s450 DA$/ })).toHaveAttribute(
      'href',
      '/reports/sales?period=all&group=operation'
    );
    const trend = await screen.findByRole('region', { name: 'Vos 12 derniers mois' });
    expect(within(trend).getByText('Bénéfice net')).toBeInTheDocument();
    expect(
      await screen.findByRole('list', { name: 'Vos meilleures ventes sur 12 mois' })
    ).toBeInTheDocument();
    expect(api.to(`GET ${WS}/reports/result`)).toHaveLength(1);
  });

  it('se contente des ventes pour qui ne voit pas les bénéfices, et de rien sans rapports', async () => {
    const api = fakeApi({ ...routes(READS), ...dashboard });
    const { unmount } = renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Vos meilleures ventes sur 12 mois' });
    expect(api.to(`GET ${WS}/reports/result`)).toHaveLength(0);
    unmount();

    queryClient.clear();
    const other = fakeApi({ ...routes(['view_sales']), ...dashboard });
    renderApp('/dashboard');
    expect(await screen.findByText('197 450 DA')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^197\s450 DA$/ })).not.toBeInTheDocument();
    expect(other.requests.some(({ url }) => url.includes('/reports'))).toBe(false);
  });
});
