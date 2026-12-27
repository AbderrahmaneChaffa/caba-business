import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  UNITS,
  expenseCategory,
  landedCost,
  landedCostLine,
  paginated,
  product,
  purchase,
  purchaseItem,
  trip,
  tripSummary,
} from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import type { LandedCostReport } from '../../shared/types';

const WS = '/workspaces/ws-1';
const VIEW = ['view_trips', 'view_purchases', 'view_products'];

const routes = (
  report: LandedCostReport,
  permissions = [...VIEW, 'manage_landed_costs']
): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
  [`GET ${WS}/purchases/pur-1/documents`]: { body: { data: [] } },
  [`GET ${WS}/purchases/pur-1/landed-cost`]: { body: { data: report } },
  [`GET ${WS}/trips/trip-1`]: { body: { data: trip() } },
  [`GET ${WS}/trips/trip-1/documents`]: { body: { data: [] } },
  [`GET ${WS}/trips/trip-1/summary`]: { body: { data: tripSummary() } },
  [`GET ${WS}/trips/trip-1/rates`]: { body: { data: [] } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/purchases`]: { body: paginated([purchase()]) },
  [`GET ${WS}/exchange-rates`]: { body: paginated([]) },
  [`GET ${WS}/currency-exchanges`]: { body: paginated([]) },
  [`GET ${WS}/currency-exchanges/summary`]: { body: { data: [] } },
  [`GET ${WS}/trips/trip-1/landed-cost`]: { body: { data: report } },
});
const section = () => screen.findByRole('region', { name: 'Coût de revient' });

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('coût de revient', () => {
  it('montre le coût d’une pièce, en dinars et dans la devise de l’achat, puis son détail', async () => {
    fakeApi(
      routes(
        landedCost({
          items: [
            landedCostLine({
              by_category: [
                { category: expenseCategory(), amount_dzd: '83750.000000' },
                {
                  category: expenseCategory({ id: 'cat-2', slug: 'transport-shipping' }),
                  amount_dzd: '37500.000000',
                },
              ],
            }),
          ],
        })
      )
    );
    const { user } = renderApp('/purchases/pur-1');

    const costs = await section();
    expect(await within(costs).findByText('Réel')).toBeInTheDocument();
    expect(costs).toHaveTextContent('365,625 DApar pcssoit 1,4625 EUR');
    expect(costs).toHaveTextContent(/Marchandise25\s000 DADépenses réparties121\s250 DA/);
    expect(costs).toHaveTextContent(/Coût total146\s250 DA/);

    await user.click(within(costs).getByText('Détail'));
    const row = (name: string) => within(costs).getByRole('row', { name: new RegExp(name) });
    expect(row('Prix d’achat')).toHaveTextContent('62,5 DA');
    expect(row('Transport et expédition')).toHaveTextContent(/93,75 DA37\s500 DA/);
    expect(row('^Coût de revient')).toHaveTextContent(/365,625 DA146\s250 DA/);
  });

  it('dit combien il manque quand des dépenses ne sont pas encore comptées', async () => {
    fakeApi(
      routes(
        landedCost({
          status: 'incomplete',
          pending_dzd: '5000.000000',
          unallocated_dzd: '2500.500000',
        })
      )
    );
    renderApp('/purchases/pur-1');
    const costs = await section();
    expect(await within(costs).findByText('Incomplet')).toBeInTheDocument();
    expect(costs).toHaveTextContent(/Il manque 7\s500,50 DA de dépenses/);
  });

  it('attend et reprend de lui-même quand la limite de requêtes est atteinte', async () => {
    let refused = false;
    fakeApi({
      ...routes(landedCost()),
      [`GET ${WS}/purchases/pur-1/landed-cost`]: () => {
        if (refused) return { body: { data: landedCost() } };
        refused = true;
        return apiError(429, 'RATE_LIMITED', { retry_after: 1 });
      },
    });
    renderApp('/purchases/pur-1');
    expect(await screen.findByText(/Cette partie s’affichera d’elle-même/)).toBeVisible();
    expect(await screen.findAllByText('365,625 DA', {}, { timeout: 4000 })).toHaveLength(2);
  });

  it('ajoute au coût du voyage les dépenses hors produits', async () => {
    fakeApi(
      routes(
        landedCost({
          status: 'estimated',
          trip_in_progress: true,
          not_carried_dzd: '8000.000000',
          trip_total_dzd: '154250.000000',
          items: Array.from({ length: 10 }, (_, index) =>
            landedCostLine({ purchase_item_id: `item-${index}` })
          ),
        })
      )
    );
    const { user } = renderApp('/trips/trip-1');
    const costs = await section();
    expect(await within(costs).findByText(/Une dépense au moins est une estimation/)).toBeVisible();
    expect(costs).toHaveTextContent(/Dépenses hors produits8\s000 DA/);
    expect(costs).toHaveTextContent(/Coût du voyage154\s250 DA/);
    expect(costs).toHaveTextContent('Le voyage n’est pas terminé');

    expect(within(costs).getAllByText('Montre')).toHaveLength(8);
    await user.click(within(costs).getByRole('button', { name: 'Afficher les 10 produits' }));
    expect(within(costs).getAllByText('Montre')).toHaveLength(10);
  });

  it('retrace les versions du coût', async () => {
    const version = {
      version: 1,
      is_current: false,
      is_estimated: false,
      product_cost_dzd: '25000.000000',
      expenses_dzd: '0.000000',
      total_dzd: '25000.000000',
      quantity_base: '400.000000',
      unit_cost_dzd: '62.500000',
      expenses: [],
      calculated_at: '2026-12-10T09:00:00Z',
      calculated_by: 'Amina Belkacem',
    };
    fakeApi({
      ...routes(landedCost()),
      [`GET ${WS}/purchases/pur-1/items/item-1/landed-costs`]: {
        body: {
          data: [
            {
              ...version,
              version: 2,
              is_current: true,
              expenses_dzd: '121250.000000',
              unit_cost_dzd: '365.625000',
              calculated_by: null,
            },
            version,
          ],
        },
      },
    });
    const { user } = renderApp('/purchases/pur-1');
    const costs = await section();
    await user.click(await within(costs).findByText('Détail'));
    await user.click(within(costs).getByRole('button', { name: 'Versions du coût' }));

    const dialog = screen.getByRole('dialog', { name: 'Versions du coût : Montre' });
    const [current, first] = await within(dialog).findAllByRole('listitem');
    expect(current).toHaveTextContent('365,625 DA / pcsEn vigueur');
    expect(first).toHaveTextContent('62,5 DA / pcs');
    expect(first).toHaveTextContent('par Amina Belkacem');
    expect(first).not.toHaveTextContent('En vigueur');
  });

  it('ne demande ni ne montre rien sans la permission, ni avant le premier achat', async () => {
    const api = fakeApi(routes(landedCost(), VIEW));
    renderApp('/purchases/pur-1');
    await screen.findByRole('heading', { name: 'PUR-0001' });
    expect(screen.queryByRole('region', { name: 'Coût de revient' })).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/purchases/pur-1/landed-cost`)).toHaveLength(0);
  });

  it('rappelle le coût de revient dans l’historique des prix du produit', async () => {
    const { id, code, order_date, exchange_rate, supplier } = purchase();
    const item = purchaseItem({ landed_cost_per_unit_dzd: '365.625000' });
    fakeApi({
      ...routes(landedCost()),
      [`GET ${WS}/products/prd-1`]: { body: { data: product() } },
      [`GET ${WS}/products/prd-1/purchases`]: {
        body: {
          ...paginated([{ ...item, purchase_id: id }]),
          purchases: { [id]: { id, code, order_date, exchange_rate, supplier, currency: 'EUR' } },
        },
      },
    });
    renderApp('/products/prd-1');
    const history = await screen.findByRole('region', { name: 'Prix d’achat obtenus' });
    await waitFor(() => expect(history).toHaveTextContent('Coût de revient : 365,625 DA'));
  });
});
