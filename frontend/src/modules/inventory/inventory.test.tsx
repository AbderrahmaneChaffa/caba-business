import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { paginated, product } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import {
  SHOP,
  batch,
  movement,
  productStock,
  stockLevel,
  transfer,
  warehouse,
} from '../../test/stockData';
import { choicesOf, choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const MANAGER = [
  'view_products',
  'view_purchases',
  'view_inventory',
  'manage_stock_movements',
  'manage_warehouses',
  'manage_landed_costs',
];
const TOTALS = { in_stock: 1, low: 0, value_dzd: '17312.500000' };

const routes = (permissions = MANAGER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/product-categories`]: { body: { data: [] } },
  [`GET ${WS}/products/options`]: { body: { data: [product()] } },
  [`GET ${WS}/warehouses`]: { body: { data: [warehouse(), SHOP] } },
  [`GET ${WS}/inventory/stock`]: { body: { ...paginated([stockLevel()]), totals: TOTALS } },
  [`GET ${WS}/inventory/stock/prd-1`]: { body: { data: productStock() } },
  [`GET ${WS}/inventory/batches`]: { body: paginated([batch()]) },
  [`GET ${WS}/inventory/movements`]: { body: paginated([movement()]) },
  [`GET ${WS}/inventory/transfers`]: { body: paginated([transfer()]) },
});

describe('stock', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('montre ce qui reste, en pièces et en cartons, avec sa valeur', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/inventory');

    const row = (await screen.findByRole('link', { name: 'Montre' })).closest('tr');
    expect(row).toHaveTextContent('277 pcs');
    expect(row).toHaveTextContent('6 ctn et 37 pcs');
    expect(row).toHaveTextContent('17 312,50 DA');
    expect(screen.getByText('Valeur du stock').parentElement).toHaveTextContent('17 312,50 DA');

    await choose(user, screen.getByLabelText('Statut'), 'À racheter');
    await choose(user, screen.getByLabelText('Dépôt'), 'Boutique');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/inventory/stock`).at(-1)?.params).toMatchObject({
        state: 'low',
        warehouse_id: 'wh-2',
      })
    );
  });

  it('ne montre ni coût ni action à un membre qui consulte seulement', async () => {
    const level = stockLevel();
    delete level.value_dzd;
    delete level.average_cost_dzd;
    fakeApi({
      ...routes(['view_inventory']),
      [`GET ${WS}/inventory/stock`]: {
        body: { ...paginated([level]), totals: { in_stock: 1, low: 0 } },
      },
    });
    const { user } = renderApp('/inventory');

    expect(await screen.findByRole('link', { name: 'Montre' })).toBeInTheDocument();
    expect(screen.queryByText('Valeur du stock')).not.toBeInTheDocument();
    expect(screen.queryByText(/DA$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Valeur' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Corriger le stock' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Mouvements' }));
    const movements = await choicesOf(user, await screen.findByLabelText('Mouvement'));
    expect(movements).toContain('Sortie');
    expect(movements).not.toContain('Coût révisé');
    await user.click(screen.getByRole('tab', { name: 'Transferts' }));
    expect(await screen.findByText('De Dépôt principal vers Boutique')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmer l’arrivée' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Dépôts' }));
    expect(await screen.findByText('Par défaut')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajouter un dépôt' })).not.toBeInTheDocument();
  });

  it('ferme le module sans la permission de voir le stock', async () => {
    const api = fakeApi(routes(['view_products']));
    renderApp('/inventory');
    expect(await screen.findByText('Votre rôle ne donne pas accès à cette page.')).toBeVisible();
    expect(api.requests.some(({ url }) => url.includes('/inventory'))).toBe(false);
  });

  it('corrige le stock après un comptage en cartons, dans le bon dépôt', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/inventory/adjustments`]: { status: 201, body: { data: {} } },
    });
    const { user } = renderApp('/inventory/prd-1');

    const places = await screen.findByRole('region', { name: 'Où se trouve-t-il ?' });
    expect(places).toHaveTextContent('Boutique40 pcs');
    const lots = screen.getByRole('region', { name: 'Arrivages en stock' });
    expect(await within(lots).findByText('reste 237 sur 400 pcs')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Corriger le stock' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('En stock : 237 pcs')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer la correction' }));
    expect(await within(dialog).findByText('Ce champ est obligatoire.')).toBeInTheDocument();

    await choose(user, within(dialog).getByLabelText('Dépôt'), 'Boutique');
    expect(within(dialog).getByText('En stock : 40 pcs')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Quantité comptée'), '2');
    await choose(user, within(dialog).getByLabelText('Unité'), 'unit-ctn');
    expect(within(dialog).getByText('Après : 80 pcs')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer la correction' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const body = api.to(`POST ${WS}/inventory/adjustments`)[0]?.body;
    expect(body).toMatchObject({
      product_id: 'prd-1',
      type: 'correction',
      reason: 'count_correction',
      warehouse_id: 'wh-2',
      unit_id: 'unit-ctn',
      counted_quantity: '2',
    });
    expect(body).not.toHaveProperty('quantity');
    expect(body).not.toHaveProperty('unit_cost');
  });

  it('retire des pièces abîmées et montre le refus du serveur', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/inventory/adjustments`]: apiError(409, 'INSUFFICIENT_STOCK'),
    });
    const { user } = renderApp('/inventory/prd-1');

    await user.click(await screen.findByRole('button', { name: 'Corriger le stock' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Retirer' }));
    await user.type(within(dialog).getByLabelText('Quantité'), '240');
    expect(within(dialog).getByText('Il n’y a pas assez de stock.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer la correction' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Il n’y a pas assez de stock.'
    );
    expect(api.to(`POST ${WS}/inventory/adjustments`)[0]?.body).toMatchObject({
      type: 'decrease',
      reason: 'damaged',
      quantity: '240',
    });

    // Ce que l'on ajoute a un coût ; ce que l'on retire garde le sien
    expect(within(dialog).queryByLabelText('Coût d’une pièce en dinars')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Ajouter' }));
    expect(within(dialog).getByLabelText('Raison')).toHaveAttribute('data-value', 'opening');
    expect(within(dialog).getByLabelText('Coût d’une pièce en dinars')).toBeInTheDocument();
  });

  it('transfère vers la boutique, puis confirme une arrivée', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/inventory/transfers`]: { status: 201, body: { data: transfer() } },
      [`PUT ${WS}/inventory/transfers/tra-1/receive`]: {
        body: { data: transfer({ status: 'received' }) },
      },
    });
    const { user } = renderApp('/inventory?tab=transfers');

    await user.click(await screen.findByRole('button', { name: 'Transférer' }));
    let dialog = await screen.findByRole('dialog');
    // Deux dépôts : le sens est déjà le bon
    expect(within(dialog).getByLabelText('Du dépôt')).toHaveAttribute('data-value', 'wh-1');
    expect(within(dialog).getByLabelText('Vers le dépôt')).toHaveAttribute('data-value', 'wh-2');
    await choose(user, within(dialog).getByLabelText('Vers le dépôt'), 'Dépôt principal');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le transfert' }));
    expect(
      await within(dialog).findByText('Choisissez deux dépôts différents.')
    ).toBeInTheDocument();
    expect(api.to(`POST ${WS}/inventory/transfers`)).toHaveLength(0);

    await choose(user, within(dialog).getByLabelText('Vers le dépôt'), 'Boutique');
    await user.click(within(dialog).getByRole('combobox', { name: /Produit 1/ }));
    await user.click(await screen.findByRole('option', { name: /Montre/ }));
    await user.type(within(dialog).getByLabelText('Quantité'), '1');
    await choose(user, within(dialog).getByLabelText('Unité'), 'unit-ctn');
    await user.click(within(dialog).getByLabelText('La marchandise est encore en route'));
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le transfert' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/inventory/transfers`)[0]?.body).toMatchObject({
      from_warehouse_id: 'wh-1',
      to_warehouse_id: 'wh-2',
      in_transit: true,
      expected_date: null,
      items: [{ product_id: 'prd-1', variant_id: null, unit_id: 'unit-ctn', quantity: '1' }],
    });

    await user.click(screen.getByRole('button', { name: 'Confirmer l’arrivée' }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmer' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/inventory/transfers/tra-1/receive`)[0]?.body).toHaveProperty(
        'received_date'
      )
    );
  });

  it('crée un dépôt et explique pourquoi un dépôt plein ne se supprime pas', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/warehouses`]: { status: 201, body: { data: SHOP } },
      [`DELETE ${WS}/warehouses/wh-2`]: apiError(409, 'STOCK_NOT_EMPTY'),
    });
    const { user } = renderApp('/inventory?tab=warehouses');

    await user.click(await screen.findByRole('button', { name: 'Ajouter un dépôt' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nom'), 'Garage');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/warehouses`)[0]?.body).toMatchObject({
      name: 'Garage',
      city: null,
      is_default: false,
    });

    // Le dépôt par défaut ne se supprime pas du tout
    expect(screen.getAllByRole('button', { name: /Supprimer/ })).toHaveLength(1);
    await user.click(
      screen.getByRole('button', { name: /Supprimer Boutique|Supprimer « Boutique/ })
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })
    );
    expect(
      await screen.findByText('Ce dépôt contient encore de la marchandise. Déplacez-la d’abord.')
    ).toBeInTheDocument();
  });

  it('répartit la valeur du stock par dépôt et par catégorie', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/inventory/valuation`]: {
        body: {
          data: {
            total_dzd: '20000.000000',
            products: 2,
            in_transit_dzd: '5000.000000',
            by_warehouse: [
              { id: 'wh-1', name: 'Dépôt principal', products: 2, value_dzd: '15000.000000' },
            ],
            by_category: [{ id: null, name: null, products: 2, value_dzd: '20000.000000' }],
          },
        },
      },
    });
    renderApp('/inventory?tab=valuation');

    const places = await screen.findByRole('region', { name: 'Par dépôt' });
    expect(places).toHaveTextContent(/Dépôt principal15.000 DA2 produits75.%/);
    expect(places).toHaveTextContent(/En route5.000 DA25.%/);
    expect(screen.getByRole('region', { name: 'Par catégorie' })).toHaveTextContent(
      /Sans catégorie20.000 DA/
    );
  });
});
