import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { UNITS, paginated, product, trip, tripSummary } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import {
  emptyResult,
  priceAdvice,
  pricedArticle,
  productProfit,
  profitOverview,
  tripProfit,
} from '../../test/profitData';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { costIn, marginIn } from './priceRules';
import { periodProblem, presetDates } from '../../shared/hooks/usePeriod';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const SEES = ['view_products', 'manage_landed_costs', 'manage_profitability'];
const DECIDES = [...SEES, 'manage_price_suggestions'];
const SETTINGS = { target_margin: '30', rounding: 'nearest_50' };

const routes = (permissions = DECIDES): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/profitability`]: { body: { data: profitOverview() } },
  [`GET ${WS}/profitability/trips`]: { body: paginated([tripProfit()]) },
  [`GET ${WS}/profitability/products`]: { body: paginated([productProfit()]) },
  [`GET ${WS}/prices`]: {
    body: {
      ...paginated([pricedArticle()]),
      counts: { missing: 0, loss: 0, low: 0 },
      settings: SETTINGS,
    },
  },
  [`GET ${WS}/products/prd-1/prices`]: { body: { data: priceAdvice() } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('période', () => {
  it('calcule les périodes toutes faites, d’un mois ou d’une année à l’autre', () => {
    expect(presetDates('2027-02-28')).toEqual({
      last12: { from: '2026-03-01', to: '2027-02-28' },
      month: { from: '2027-02-01', to: '2027-02-28' },
      year: { from: '2027-01-01', to: '2027-02-28' },
      lastYear: { from: '2026-01-01', to: '2026-12-31' },
    });
    expect(presetDates('2026-12-27').last12.from).toBe('2026-01-01');
  });

  it('écarte les dates à l’envers, trop longues ou en cours de frappe', () => {
    expect(periodProblem({ from: '2026-02-01', to: '2026-01-31' })).toBe(
      'profitability.datesInvalid'
    );
    expect(periodProblem({ from: '0002-01-01', to: '2026-01-31' })).toBe(
      'profitability.datesTooLong'
    );
    expect(periodProblem({ from: '2021-02-01', to: '2026-01-31' })).toBeNull();
  });
});

describe('résultat', () => {
  it('va des ventes au bénéfice net, et sépare l’argent réellement passé', async () => {
    const { months: active } = profitOverview();
    fakeApi({
      ...routes(),
      [`GET ${WS}/profitability`]: {
        body: {
          data: profitOverview({
            months: [
              { month: '2026-09', ...emptyResult },
              { month: '2026-10', ...emptyResult },
              ...active,
            ],
          }),
        },
      },
    });
    renderApp('/profitability');

    const statement = await screen.findByRole('region', { name: 'Ce que vous avez gagné' });
    expect(statement).toHaveTextContent('Ventes, retours déduits89 950 DA');
    expect(statement).toHaveTextContent('Coût des pièces vendues-65 446,88 DA');
    // La marge se rapporte au prix, le bénéfice sur coût au coût : jamais confondus
    expect(statement).toHaveTextContent('27,2 % du prix de vente, 37,4 % du coût');
    expect(statement).toHaveTextContent('Pertes de stock-1 096,88 DA');
    expect(statement).toHaveTextContent('Frais administratifs-2 500 DA');
    expect(statement).toHaveTextContent('Bénéfice net20 906,25 DA');
    // Rien à signaler : la ligne n'apparaît pas
    expect(statement).not.toHaveTextContent('Frais arrivés après la vente');

    const cash = screen.getByRole('region', { name: 'Argent reçu et versé' });
    expect(cash).toHaveTextContent('Différence-88 800 DA');
    // Le rouge signale une perte, pas un coût ordinaire
    expect(within(statement).getByText(/65\s446,88 DA/)).not.toHaveClass('text-loss-700');
    expect(within(statement).getByText(/1\s096,88 DA/)).toHaveClass('text-loss-700');
    expect(within(cash).getByText(/88\s800 DA/)).toHaveClass('text-loss-700');

    // Le mois le plus récent d'abord, sans les mois d'avant la première opération
    const months = within(screen.getByRole('region', { name: 'Mois par mois' }));
    expect(months.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'déc. 2026',
      'nov. 2026',
    ]);
  });

  it('étudie une autre période, sans rien demander pour des dates impossibles', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/profitability?period=custom&from=2026-02-01&to=2026-01-31');

    expect(
      await screen.findByText('La date de début doit précéder la date de fin.')
    ).toBeInTheDocument();
    expect(api.to(`GET ${WS}/profitability`)).toHaveLength(0);

    await choose(user, screen.getByLabelText('Période'), 'L’année dernière');
    await screen.findByRole('region', { name: 'Ce que vous avez gagné' });
    const { from, to } = api.to(`GET ${WS}/profitability`)[0]?.params ?? {};
    expect(from).toMatch(/^\d{4}-01-01$/);
    expect(to).toMatch(/^\d{4}-12-31$/);
  });

  it('dit simplement quand il ne s’est rien passé', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/profitability`]: {
        body: { data: profitOverview({ total: emptyResult, months: [] }) },
      },
    });
    renderApp('/profitability');
    expect(await screen.findByText('Rien pendant cette période')).toBeInTheDocument();
  });
});

describe('comparaisons', () => {
  it('compare les voyages : coût, ventes, résultat à ce jour et résultat prévu', async () => {
    const api = fakeApi({
      ...routes([...SEES, 'view_trips']),
      [`GET ${WS}/profitability/trips`]: {
        body: paginated([tripProfit(), tripProfit({ unpriced_quantity: '12.000000' })]),
      },
    });
    const { user } = renderApp('/profitability?tab=trips');

    const [first, second] = await screen.findAllByRole('link', { name: 'Istanbul' });
    expect(first).toHaveAttribute('href', '/trips/trip-1');
    const row = first?.closest('tr');
    expect(row).toHaveTextContent('61,5 % du coût récupéré par les ventes');
    expect(row).toHaveTextContent('-56 300 DA');
    expect(row).toHaveTextContent('57 605 DA');
    expect(row).not.toHaveTextContent('Sans les pièces qui n’ont pas de prix');
    expect(second?.closest('tr')).toHaveTextContent('Sans les pièces qui n’ont pas de prix');

    await choose(user, screen.getByLabelText('Trier'), 'Le moins bon résultat');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/profitability/trips`).at(-1)?.params.sort).toBe('net_result')
    );
  });

  it('classe les produits par bénéfice, frais arrivés après coup compris', async () => {
    fakeApi(routes());
    renderApp('/profitability?tab=products');
    const row = (await screen.findByRole('link', { name: 'Montre' })).closest('tr');
    expect(row).toHaveTextContent('179 pcs');
    // 65 446,875 au moment de la vente, et 1 000 arrivés ensuite
    expect(row).toHaveTextContent('66 446,88 DA');
    expect(row).toHaveTextContent('23 503,12 DA');
  });

  it('ne montre que les prix à qui ne suit pas les bénéfices', async () => {
    const api = fakeApi(routes(['manage_landed_costs', 'manage_price_suggestions']));
    renderApp('/profitability');
    expect(await screen.findByRole('link', { name: 'Montre' })).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/profitability`)).toHaveLength(0);
  });

  it('reste fermé à un employé', async () => {
    const api = fakeApi(routes(['view_products', 'view_sales']));
    renderApp('/profitability');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Rentabilité' })).not.toBeInTheDocument();
    expect(api.requests.filter(({ url }) => /profitability|prices/.test(url))).toHaveLength(0);
  });
});

describe('sur les fiches', () => {
  const tripRoutes = {
    [`GET ${WS}/trips/trip-1`]: { body: { data: trip() } },
    [`GET ${WS}/trips/trip-1/summary`]: { body: { data: tripSummary() } },
    [`GET ${WS}/trips/trip-1/documents`]: { body: { data: [] } },
    [`GET ${WS}/trips/trip-1/landed-cost`]: apiError(404, 'NOT_FOUND'),
  };

  it('dit où en est un voyage', async () => {
    fakeApi({
      ...routes([...SEES, 'view_trips']),
      ...tripRoutes,
      [`GET ${WS}/profitability/trips/trip-1`]: { body: { data: tripProfit() } },
    });
    renderApp('/trips/trip-1');
    const card = await screen.findByRole('region', { name: 'Rentabilité' });
    expect(await within(card).findByRole('progressbar')).toHaveAttribute('aria-valuenow', '62');
    expect(card).toHaveTextContent('Achats 25 000 DA, dépenses 121 250 DA');
    expect(card).toHaveTextContent('Résultat à ce jour-56 300 DA');
    expect(card).toHaveTextContent('218 pièces, pour 113 905 DA au prix décidé');
  });

  it('ne calcule rien pour un voyage annulé, ni pour qui ne suit pas les bénéfices', async () => {
    const api = fakeApi({
      ...routes([...SEES, 'view_trips']),
      ...tripRoutes,
      [`GET ${WS}/trips/trip-1`]: { body: { data: trip({ status: 'cancelled' }) } },
    });
    renderApp('/trips/trip-1');
    expect(await screen.findByRole('heading', { name: 'Istanbul' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Rentabilité' })).not.toBeInTheDocument();
    expect(api.requests.filter(({ url }) => url.includes('profitability'))).toHaveLength(0);
  });

  it('montre les prix décidés d’un produit et mène à leur page', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1`]: { body: { data: product({ track_inventory: false }) } },
      [`GET ${WS}/products/prd-1/prices`]: {
        body: {
          data: priceAdvice({
            units: [
              {
                unit_id: 'unit-pcs',
                factor: '1',
                price: '550.000000',
                set_at: '2026-12-20T09:00:00Z',
                set_by: null,
                gross_profit: '184.375000',
                margin_percentage: '33.522727',
                markup_percentage: '50.427350',
              },
            ],
          }),
        },
      },
    });
    renderApp('/products/prd-1');
    const card = await screen.findByRole('region', { name: 'Prix de vente' });
    expect(await within(card).findByText('550 DA / pcs')).toBeInTheDocument();
    expect(card).toHaveTextContent('Bénéfice : 184,38 DA');
    expect(within(card).getByRole('link', { name: 'Choisir les prix' })).toHaveAttribute(
      'href',
      '/profitability/prices/prd-1'
    );
  });
});

describe('liste des prix', () => {
  it('met en avant ce qui se vend à perte et change la marge visée', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/prices`]: {
        body: {
          ...paginated([
            pricedArticle({ state: 'loss', margin_percentage: '-4.464286' }),
            pricedArticle({
              variant: { id: 'var-1', code: 'M-BLEU', name: 'Bleue' },
              state: 'missing',
              prices: [],
              margin_percentage: null,
              unit_cost_dzd: null,
            }),
          ]),
          counts: { missing: 1, loss: 1, low: 2 },
          settings: SETTINGS,
        },
      },
      [`PUT ${WS}/price-settings`]: { body: { data: SETTINGS } },
    });
    const { user } = renderApp('/profitability?tab=prices');

    expect(await screen.findByRole('alert')).toHaveTextContent('1 produit vendu à perte');
    const [first, second] = screen.getAllByRole('link', { name: 'Montre' });
    expect(first?.closest('tr')).toHaveTextContent('Vendu à perte');
    expect(first?.closest('tr')).toHaveTextContent('20 900 DA / ctn');
    expect(second).toHaveAttribute('href', '/profitability/prices/prd-1?variant=var-1');
    expect(second?.closest('tr')).toHaveTextContent('Coût inconnu');

    await user.click(screen.getByRole('button', { name: '2 produits sous la marge visée' }));
    await waitFor(() => expect(api.to(`GET ${WS}/prices`).at(-1)?.params.state).toBe('low'));

    await user.click(screen.getByRole('button', { name: 'Modifier' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Marge visée et arrondi' }));
    const margin = dialog.getByLabelText('Marge visée, sur le prix de vente (%)');
    await user.clear(margin);
    await user.type(margin, '100');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await dialog.findByText(/une marge de 1 à 95 %/)).toBeInTheDocument();
    await user.clear(margin);
    await user.type(margin, '32,5');
    await choose(user, dialog.getByLabelText('Arrondi'), 'nearest_100');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`PUT ${WS}/price-settings`)[0]?.body).toEqual({
      target_margin: '32.5',
      rounding: 'nearest_100',
    });
  });
});

describe('prix d’un produit', () => {
  it('n’accepte que des marges et des coûts que l’API peut calculer', () => {
    expect(['1', '95', '32,5', '30.00'].map(marginIn)).toEqual(['1', '95', '32.5', '30.00']);
    expect(['0', '0.99', '95,01', '100', '30,125', '', 'x'].map(marginIn)).toEqual(
      Array(7).fill(null)
    );
    expect(['365,625', '0', '1.1234567', 'x'].map(costIn)).toEqual(['365.625', null, null, null]);
  });

  it('reprend un prix conseillé, le corrige et l’enregistre avec le coût du jour', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/products/prd-1/prices`]: { body: { data: priceAdvice() } },
    });
    const { user } = renderApp('/profitability/prices/prd-1');

    expect(await screen.findByText('Achat PUR-0001 du 7 déc. 2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Reprendre les prix à 30\s% de marge$/ }));
    const piece = screen.getByLabelText('Prix par pièce');
    const carton = screen.getByLabelText('Prix par carton');
    expect(piece).toHaveValue('550');
    expect(carton).toHaveValue('20900');

    // Sous le coût de 14 625 DA, l'écran le dit pendant la frappe
    await user.clear(carton);
    await user.type(carton, '14 000');
    expect(await screen.findByText('Vente à perte : -625 DA')).toBeInTheDocument();
    await user.clear(carton);
    await user.click(screen.getByRole('button', { name: 'Enregistrer mes prix' }));

    await waitFor(() => expect(api.to(`PUT ${WS}/products/prd-1/prices`)).toHaveLength(1));
    expect(api.to(`PUT ${WS}/products/prd-1/prices`)[0]?.body).toEqual({
      variant_id: null,
      unit_cost: '365.625000',
      margin: '30',
      rounding: 'nearest_50',
      prices: [
        { unit_id: 'unit-pcs', price: '550' },
        { unit_id: 'unit-ctn', price: null },
      ],
    });
  });

  it('essaie un autre coût et une autre marge sans interroger l’API à chaque touche', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/profitability/prices/prd-1');
    await user.click(await screen.findByLabelText('Autre coût'));
    expect(
      screen.getByText('Saisissez un coût pour voir les prix conseillés.')
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Coût d’une pièce, en dinars'), '412,5');
    const margin = screen.getByLabelText('Marge visée, sur le prix de vente (%)');
    await user.clear(margin);
    await user.type(margin, '35');

    await waitFor(() =>
      expect(api.to(`GET ${WS}/products/prd-1/prices`).at(-1)?.params).toMatchObject({
        basis: 'custom',
        unit_cost: '412.5',
        margin: '35',
      })
    );
    expect(api.to(`GET ${WS}/products/prd-1/prices`).length).toBeLessThan(6);
  });

  it('demande le coût d’un produit jamais acheté', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1/prices`]: {
        body: {
          data: priceAdvice({
            costs: { latest: null, average: null },
            basis: 'average',
            unit_cost_dzd: null,
            tiers: [],
          }),
        },
      },
    });
    renderApp('/profitability/prices/prd-1');
    expect(await screen.findByText(/Aucun arrivage connu/)).toBeInTheDocument();
    expect(screen.getByLabelText('Coût d’une pièce, en dinars')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('donne à une variante ses propres prix', async () => {
    const variant = {
      id: 'var-1',
      code: 'M-BLEU',
      name: 'Bleue',
      barcode: null,
      is_active: true,
      attributes: null,
    };
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1/prices`]: ({ params }) => ({
        body: {
          data: priceAdvice({
            product: product({ variants: [variant] }),
            variant_id: (params.variant_id as string) ?? null,
          }),
        },
      }),
    });
    const { user } = renderApp('/profitability/prices/prd-1');
    await choose(user, await screen.findByLabelText('Pour'), 'Bleue');
    expect(await screen.findByText(/Sans prix à elle, cette variante/)).toBeInTheDocument();
    expect(api.to(`GET ${WS}/products/prd-1/prices`).at(-1)?.params.variant_id).toBe('var-1');
  });

  it('laisse un comptable consulter les prix, sans les changer', async () => {
    fakeApi({
      ...routes(SEES),
      [`GET ${WS}/products/prd-1/prices`]: {
        body: {
          data: priceAdvice({
            units: [
              {
                unit_id: 'unit-pcs',
                factor: '1',
                price: '550.000000',
                set_at: '2026-12-20T09:00:00Z',
                set_by: 'Amina Belkacem',
              },
            ],
            history: [
              {
                id: 'h-2',
                unit: { id: 'unit-pcs', symbol: 'pcs' },
                price: '550.000000',
                unit_cost_dzd: '365.625000',
                target_margin: '30.00',
                created_at: '2026-12-20T09:00:00Z',
                ended_at: null,
                created_by: 'Amina Belkacem',
              },
              {
                id: 'h-1',
                unit: { id: 'unit-pcs', symbol: 'pcs' },
                price: '500.000000',
                unit_cost_dzd: null,
                target_margin: null,
                created_at: '2026-12-10T09:00:00Z',
                ended_at: '2026-12-20T09:00:00Z',
                created_by: null,
              },
            ],
          }),
        },
      },
    });
    renderApp('/profitability/prices/prd-1');

    const yours = await screen.findByRole('region', { name: 'Vos prix' });
    expect(yours).toHaveTextContent('Prix par pièce550 DA');
    expect(yours).toHaveTextContent('Bénéfice : 184,38 DA · 33,5 % du prix de vente');
    expect(yours).toHaveTextContent('Décidé le 20 déc. 2026 par Amina Belkacem');
    expect(within(yours).queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reprendre/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enregistrer mes prix' })).not.toBeInTheDocument();
    const history = screen.getByRole('region', { name: 'Historique' });
    expect(history).toHaveTextContent('En vigueur');
    expect(history).toHaveTextContent('Jusqu’au 20 déc. 2026');
  });

  it('garde les prix saisis si l’enregistrement échoue', async () => {
    fakeApi({
      ...routes(),
      [`PUT ${WS}/products/prd-1/prices`]: apiError(409, 'CONFLICT'),
    });
    const { user } = renderApp('/profitability/prices/prd-1');
    await user.type(await screen.findByLabelText('Prix par pièce'), '600');
    await user.click(screen.getByRole('button', { name: 'Enregistrer mes prix' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('Prix par pièce')).toHaveValue('600');
  });
});
