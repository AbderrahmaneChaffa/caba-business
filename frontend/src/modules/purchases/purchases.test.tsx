import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  UNITS,
  currency,
  paginated,
  paymentMethod,
  product,
  purchase,
  purchaseItem,
  purchasePayment,
  trip,
  tripSummary,
} from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { reception } from '../../test/stockData';
import { choicesOf, choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const MANAGER = [
  'view_trips',
  'view_suppliers',
  'view_products',
  'view_purchases',
  'create_purchases',
  'edit_purchases',
  'delete_purchases',
  'receive_purchases',
  'manage_purchase_payments',
];
const TOTALS = { count: 1, total_amount_dzd: '25000.000000', balance_due_dzd: '10000.000000' };

const routes = (permissions = MANAGER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/payment-methods`]: {
    body: { data: [paymentMethod(), paymentMethod({ id: 'pm-old', name: 'X', is_active: false })] },
  },
  [`GET ${WS}/suppliers/options`]: {
    body: {
      data: [
        {
          id: 'sup-1',
          code: 'SUP-0001',
          name: 'Yiwu Trading',
          is_active: true,
          preferred_currency_id: 'cur-EUR',
        },
      ],
    },
  },
  [`GET ${WS}/trips/options`]: {
    body: {
      data: [
        {
          id: 'trip-1',
          code: 'TRP-0001',
          name: 'Istanbul',
          status: 'in_progress',
          currency_id: 'cur-USD',
        },
      ],
    },
  },
  [`GET ${WS}/products/options`]: { body: { data: [product()] } },
  [`GET ${WS}/exchange-rates/suggest`]: {
    body: { data: { rate: '250.00000000', origin: 'trip_exchanges', official_rate: null } },
  },
  [`GET ${WS}/purchases`]: { body: { ...paginated([purchase()]), totals: TOTALS } },
  [`GET ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
  [`GET ${WS}/purchases/pur-1/documents`]: { body: { data: [] } },
  [`GET ${WS}/purchases/pur-1/receptions`]: { body: { data: [] } },
  [`GET ${WS}/warehouses`]: { body: { data: [] } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('achats', () => {
  it('liste les achats avec les totaux et filtre par paiement', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/purchases');

    const row = (await screen.findByRole('link', { name: 'Yiwu Trading' })).closest('tr');
    expect(row).toHaveTextContent('PUR-0001');
    expect(row).toHaveTextContent(/100 EUR25\s000 DA/);
    expect(screen.getByText('Commandé et reçu').nextSibling).toHaveTextContent(/25\s000 DA/);
    await choose(user, screen.getByLabelText('Paiements'), 'unpaid');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/purchases`).at(-1)?.params).toMatchObject({
        payment_status: 'unpaid',
      })
    );
  });

  it('enregistre une commande avec un aperçu exact et la devise du fournisseur', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/purchases`]: { status: 201, body: { data: purchase() } },
    });
    const { user } = renderApp('/purchases/new');

    await choose(user, await screen.findByLabelText('Fournisseur'), 'sup-1');
    expect(screen.getByLabelText('Devise')).toHaveAttribute('data-value', 'cur-EUR');
    expect(await screen.findByText('Vide : 250 DA, votre dernier taux connu.')).toBeInTheDocument();

    // Au clavier : la saisie, puis Entrée sur la proposition
    await user.type(screen.getByRole('combobox', { name: 'Produit 1' }), 'mon');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/products/options`).at(-1)?.params).toEqual({ search: 'mon' })
    );
    await screen.findByRole('option', { name: /Montre/ });
    await user.keyboard('{Enter}');
    expect(screen.getByRole('combobox', { name: 'Produit 1' })).toHaveValue('Montre (PRD-0001)');
    expect(screen.getByLabelText('Unité')).toHaveAttribute('data-value', 'unit-ctn');

    await user.type(screen.getByLabelText('Quantité'), '10');
    await user.type(screen.getByLabelText('Prix (EUR)'), '10,50');
    await user.click(screen.getByText('Remise ou remarque'));
    await user.type(screen.getByLabelText('Remise'), '20');
    expect(screen.getByText('400 pcs')).toBeInTheDocument();
    expect(screen.getByText('0,21 EUR / pcs')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Transport'), '16');
    const totals = screen.getAllByRole('status').at(-1);
    expect(totals).toHaveTextContent(/Marchandise84 EURTotal100 EUR/);
    expect(totals).toHaveTextContent(/25\s000 DA/);

    await user.click(screen.getByRole('button', { name: 'Enregistrer la commande' }));
    await waitFor(() => expect(currentPath()).toBe('/purchases/pur-1'));
    expect(api.to(`POST ${WS}/purchases`)[0]?.body).toMatchObject({
      status: 'ordered',
      supplier_id: 'sup-1',
      trip_id: null,
      currency_id: 'cur-EUR',
      exchange_rate: null,
      shipping_cost: '16',
      discount_amount: '0',
      items: [
        {
          product_id: 'prd-1',
          variant_id: null,
          unit_id: 'unit-ctn',
          quantity: '10',
          unit_price: '10.50',
          price_basis: 'unit',
          discount_percentage: '20',
        },
      ],
    });
  });

  it('garde un brouillon et signale les champs manquants', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/purchases`]: { status: 201, body: { data: purchase({ status: 'draft' }) } },
    });
    const { user } = renderApp('/purchases/new?supplier_id=sup-1&trip_id=trip-1');

    await user.click(await screen.findByRole('button', { name: 'Garder en brouillon' }));
    expect(await screen.findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/purchases`)).toHaveLength(0);

    await user.click(screen.getByRole('combobox', { name: 'Produit 1' }));
    await user.click(await screen.findByRole('option', { name: /Montre/ }));
    await user.type(screen.getByLabelText('Quantité'), '1');
    await user.type(screen.getByLabelText('Prix (EUR)'), '0');
    await user.click(screen.getByText('Remise ou remarque'));
    await user.type(screen.getByLabelText('Remise'), '150');
    await user.click(screen.getByRole('button', { name: 'Garder en brouillon' }));
    expect(await screen.findByText('Saisissez un pourcentage entre 0 et 100.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Remise'));
    await user.click(screen.getByRole('button', { name: 'Garder en brouillon' }));
    await waitFor(() =>
      expect(api.to(`POST ${WS}/purchases`)[0]?.body).toMatchObject({
        status: 'draft',
        trip_id: 'trip-1',
      })
    );
  });

  it('modifie une ligne sans changer son identifiant ni le taux de l’achat', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
    });
    const { user } = renderApp('/purchases/pur-1/edit');

    expect(
      await screen.findByText('Vide : 250 DA, le taux déjà enregistré pour cet achat.')
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Quantité'));
    await user.type(screen.getByLabelText('Quantité'), '12');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/purchases/pur-1`)[0]?.body).toMatchObject({
        exchange_rate: null,
        items: [{ id: 'item-1', quantity: '12', unit_price: '10' }],
      })
    );
    expect(api.to(`PUT ${WS}/purchases/pur-1`)[0]?.body).not.toHaveProperty('status');
    expect(api.to(`GET ${WS}/exchange-rates/suggest`)).toHaveLength(0);
  });

  it('réceptionne toute la commande à une date', async () => {
    const received = purchase({
      status: 'received',
      next_statuses: ['ordered'],
      is_editable: false,
      received_date: '2026-12-20',
      items: [purchaseItem({ quantity_received: '400.000000' })],
    });
    let isReceived = false;
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/purchases/pur-1`]: () => ({ body: { data: isReceived ? received : purchase() } }),
      [`POST ${WS}/purchases/pur-1/receptions`]: () => {
        isReceived = true;
        return { status: 201, body: { data: [reception()] } };
      },
      [`PUT ${WS}/purchases/pur-1/status`]: () => {
        isReceived = false;
        return { body: { data: purchase() } };
      },
    });
    const { user } = renderApp('/purchases/pur-1');

    const goods = await screen.findByRole('region', { name: 'Marchandise' });
    expect(goods).toHaveTextContent('10 ctn = 400 pcs');
    expect(goods).toHaveTextContent('0,25 EUR / pcs · 62,5 DA / pcs');
    await user.click(screen.getByRole('button', { name: 'Réceptionner' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer la réception' }));

    const reopen = await screen.findByRole('button', { name: 'Rouvrir' });
    const body = api.to(`POST ${WS}/purchases/pur-1/receptions`)[0]?.body;
    expect(body).toMatchObject({ warehouse_id: null });
    expect(body).toHaveProperty('received_date');
    expect(body).not.toHaveProperty('items');
    expect(screen.queryByRole('link', { name: 'Modifier' })).not.toBeInTheDocument();

    // Rouvrir vide le stock : rien ne part avant la confirmation
    await user.click(reopen);
    const question = await screen.findByRole('alertdialog');
    expect(question).toHaveTextContent('Toute la marchandise reçue ressort du stock');
    expect(api.to(`PUT ${WS}/purchases/pur-1/status`)).toHaveLength(0);
    await user.click(within(question).getByRole('button', { name: 'Rouvrir' }));
    expect(await screen.findByRole('button', { name: 'Réceptionner' })).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/purchases/pur-1/status`)[0]?.body).toEqual({ status: 'ordered' });
  });

  it('réceptionne le reste d’une commande arrivée en partie', async () => {
    const partial = purchase({
      status: 'partial',
      next_statuses: ['received', 'ordered'],
      is_editable: false,
      items: [purchaseItem({ quantity_received: '130.000000' })],
    });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/purchases/pur-1`]: { body: { data: partial } },
      [`GET ${WS}/purchases/pur-1/receptions`]: { body: { data: [reception()] } },
      [`POST ${WS}/purchases/pur-1/receptions`]: { status: 201, body: { data: [] } },
      [`POST ${WS}/purchases/pur-1/receptions/rec-1/cancel`]: apiError(409, 'STOCK_USED'),
    });
    const { user } = renderApp('/purchases/pur-1');

    expect(await screen.findByRole('region', { name: 'Marchandise' })).toHaveTextContent(
      'reçu : 130 pcs'
    );
    await user.click(screen.getByRole('button', { name: 'Réceptionner' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Une partie seulement' }));
    expect(within(dialog).getByText('Reste à recevoir : 270 pcs')).toBeInTheDocument();
    // Un carton est entamé : le reste se compte en pièces
    const quantity = within(dialog).getByLabelText('Quantité reçue : Montre');
    expect(quantity).toHaveValue('270');
    expect(within(dialog).getByLabelText('Unité')).toHaveAttribute('data-value', 'unit-pcs');
    await user.clear(quantity);
    await user.type(quantity, '5');
    await choose(user, within(dialog).getByLabelText('Unité'), 'unit-ctn');
    await user.click(within(dialog).getByRole('radio', { name: 'Il n’arrivera pas' }));
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer la réception' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/purchases/pur-1/receptions`)[0]?.body).toMatchObject({
      rest: 'missing',
      items: [{ purchase_item_id: 'item-1', quantity: '5', unit_id: 'unit-ctn' }],
    });

    // Des pièces déjà vendues ou déplacées : la réception ne s'annule plus
    const receptions = screen.getByRole('region', { name: 'Réceptions' });
    await user.click(within(receptions).getByRole('button', { name: 'Annuler REC-0001' }));
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Motif'), 'Erreur de saisie');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler la réception' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Certaines de ces pièces ont déjà été sorties ou déplacées.'
    );
  });

  it('paie dans une autre devise en précisant le montant déduit', async () => {
    const paid = purchase({
      payment_status: 'partial',
      paid_amount: '40.000000',
      paid_amount_dzd: '10400.000000',
      balance_due: '60.000000',
      exchange_gap_dzd: '400.000000',
      payments: [purchasePayment()],
    });
    let calls = 0;
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/purchases/pur-1/payments`]: () =>
        calls++ === 0
          ? {
              status: 422,
              body: { errors: { settled_amount: ['Ce montant dépasse le reste à payer.'] } },
            }
          : { status: 201, body: { data: paid } },
      [`POST ${WS}/purchases/pur-1/payments/pay-1/cancel`]: { body: { data: purchase() } },
    });
    const { user } = renderApp('/purchases/pur-1');

    await user.click(await screen.findByRole('button', { name: 'Ajouter un paiement' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByLabelText('Montant versé')).toHaveValue('100');
    await user.clear(within(dialog).getByLabelText('Montant versé'));
    await user.type(within(dialog).getByLabelText('Montant versé'), '10400');
    await choose(user, within(dialog).getByLabelText('Devise'), 'cur-DZD');
    // Un moyen de paiement archivé n'est plus proposé
    const methods = await choicesOf(user, within(dialog).getByLabelText('Moyen de paiement'));
    expect(methods).toContain('Espèces');
    expect(methods).not.toContain('X');
    await choose(user, within(dialog).getByLabelText('Moyen de paiement'), 'pm-cash');
    expect(within(dialog).getByText(/Au taux de l’achat : 41,60 EUR/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(dialog).findByText('Ce champ est obligatoire.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Montant déduit de l’achat (EUR)'), '40');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    expect(
      await within(dialog).findByText('Ce montant dépasse le reste à payer.')
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    const payments = await screen.findByRole('region', { name: 'Paiements' });
    await waitFor(() => expect(payments).toHaveTextContent('Reste à payer60 EUR'));
    expect(payments).toHaveTextContent(/Écart de change\+400 DA/);
    expect(api.to(`POST ${WS}/purchases/pur-1/payments`)[1]?.body).toMatchObject({
      amount: '10400',
      currency_id: 'cur-DZD',
      settled_amount: '40',
      exchange_rate: null,
      payment_method_id: 'pm-cash',
    });

    await user.click(within(payments).getByRole('button', { name: 'Annuler le paiement' }));
    const cancel = await screen.findByRole('dialog');
    await user.type(within(cancel).getByLabelText('Motif'), 'Erreur');
    await user.click(within(cancel).getByRole('button', { name: 'Annuler le paiement' }));
    await waitFor(() => expect(payments).toHaveTextContent('Aucun paiement.'));
  });

  it('refuse d’annuler un achat payé, avec l’explication', async () => {
    fakeApi({
      ...routes(),
      [`PUT ${WS}/purchases/pur-1/status`]: apiError(409, 'HAS_PAYMENTS'),
    });
    const { user } = renderApp('/purchases/pur-1');

    await user.click(await screen.findByRole('button', { name: 'Annuler l’achat' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Motif'), 'Doublon');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler l’achat' }));
    expect(
      await screen.findByText('Des paiements sont enregistrés. Annulez-les d’abord.')
    ).toBeInTheDocument();
  });

  it('montre la fiche sans action à un rôle en lecture seule', async () => {
    fakeApi(routes(['view_purchases']));
    renderApp('/purchases/pur-1');

    expect(await screen.findByRole('heading', { name: 'PUR-0001' })).toBeInTheDocument();
    for (const name of ['Réceptionner', 'Annuler l’achat', 'Ajouter un paiement', 'Supprimer'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Modifier' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Yiwu Trading' })).not.toBeInTheDocument();
  });

  it('relie les achats au voyage et mesure le budget engagé', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/trips/trip-1`]: { body: { data: trip() } },
      [`GET ${WS}/trips/trip-1/documents`]: { body: { data: [] } },
      [`GET ${WS}/exchange-rates`]: { body: paginated([]) },
      [`GET ${WS}/currency-exchanges/summary`]: { body: { data: [] } },
      [`GET ${WS}/trips/trip-1/summary`]: {
        body: {
          data: tripSummary({
            budget_dzd: '20000.000000',
            purchases: { count: 1, total_dzd: '25000.000000', balance_due_dzd: '0' },
            spent_dzd: '25000.000000',
            remaining_dzd: '-5000.000000',
            used_percent: '125.00',
          }),
        },
      },
    });
    renderApp('/trips/trip-1');

    const purchases = await screen.findByRole('region', { name: 'Achats' });
    expect(await within(purchases).findByRole('link', { name: 'Yiwu Trading' })).toHaveAttribute(
      'href',
      '/purchases/pur-1'
    );
    expect(within(purchases).getByRole('link', { name: 'Nouvel achat' })).toHaveAttribute(
      'href',
      '/purchases/new?trip_id=trip-1'
    );
    const budget = screen.getByRole('region', { name: 'Budget' });
    await waitFor(() => expect(budget).toHaveTextContent(/Dépassement : 5\s000 DA/));
    expect(within(budget).getByRole('progressbar')).toHaveAttribute('aria-valuetext', '125 %');
  });

  it('compare les prix obtenus sur la fiche du produit', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1`]: { body: { data: product() } },
      [`GET ${WS}/products/prd-1/purchases`]: {
        body: {
          ...paginated([{ ...purchaseItem(), purchase_id: 'pur-1' }]),
          purchases: {
            'pur-1': {
              id: 'pur-1',
              code: 'PUR-0001',
              order_date: '2026-12-08',
              exchange_rate: '250.00000000',
              supplier: { id: 'sup-1', name: 'Yiwu Trading' },
              currency: currency('EUR').code,
            },
          },
        },
      },
    });
    renderApp('/products/prd-1');

    const history = await screen.findByRole('region', { name: 'Prix d’achat obtenus' });
    await waitFor(() => expect(history).toHaveTextContent('Yiwu Trading'));
    expect(history).toHaveTextContent('0,25 EUR / pcs62,5 DA / pcs');
  });
});
