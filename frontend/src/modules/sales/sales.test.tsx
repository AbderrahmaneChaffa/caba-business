import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { UNITS, paginated, paymentMethod, product } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import {
  customer,
  customerOption,
  sale,
  saleHint,
  saleItem,
  salePayment,
  saleReturn,
  soldLine,
  withoutCosts,
} from '../../test/saleData';
import { SHOP, movement, warehouse } from '../../test/stockData';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const OWNER = [
  'view_products',
  'view_purchases',
  'view_inventory',
  'view_sales',
  'create_sales',
  'edit_sales',
  'delete_sales',
  'manage_sale_payments',
  'manage_returns',
  'manage_customers',
  'manage_landed_costs',
];
const TOTALS = {
  count: 1,
  total_amount: '12000.000000',
  balance_due: '9000.000000',
  gross_profit: '4300.000000',
};

const routes = (permissions = OWNER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/payment-methods`]: {
    body: { data: [paymentMethod(), paymentMethod({ id: 'pm-old', name: 'X', is_active: false })] },
  },
  [`GET ${WS}/warehouses`]: { body: { data: [warehouse()] } },
  [`GET ${WS}/products/options`]: { body: { data: [product()] } },
  [`GET ${WS}/customers/options`]: {
    body: {
      data: [
        customerOption(),
        customerOption({ id: 'cus-old', name: 'Parti', is_active: false, balance: '0.000000' }),
      ],
    },
  },
  [`GET ${WS}/sales/hint`]: { body: { data: saleHint() } },
  [`GET ${WS}/sales`]: { body: { ...paginated([sale()]), totals: TOTALS } },
  [`GET ${WS}/sales/sale-1`]: { body: { data: sale() } },
  [`GET ${WS}/customers/cus-1`]: { body: { data: customer() } },
});

type User = ReturnType<typeof renderApp>['user'];

/** Première ligne : des montres, à la quantité et au prix donnés, à la pièce. */
async function fillLine(user: User, quantity: string, price: string) {
  await user.type(await screen.findByRole('combobox', { name: 'Produit 1' }), 'mon');
  await user.click(await screen.findByRole('option', { name: /Montre/ }));
  await user.type(screen.getByLabelText('Quantité'), quantity);
  await user.type(screen.getByLabelText('Prix (DA)'), price);
}

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('liste des ventes', () => {
  it('résume ce qui est vendu, à encaisser et gagné, et se filtre', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales`]: {
        body: {
          ...paginated([
            sale({ payment_status: 'partial', balance_due: '9000.000000', is_overdue: true }),
            sale({ id: 'sale-2', code: 'VTE-0002', customer_id: null, customer: null }),
          ]),
          totals: TOTALS,
        },
      },
    });
    const { user } = renderApp('/sales');

    const row = (await screen.findByRole('link', { name: 'Bazar El Baraka' })).closest('tr');
    expect(row).toHaveTextContent('Payée en partie');
    expect(row).toHaveTextContent('En retard');
    expect(row).toHaveTextContent('Reste à encaisser 9 000 DA');
    expect(screen.getByRole('link', { name: 'Client de passage' })).toHaveAttribute(
      'href',
      '/sales/sale-2'
    );
    expect(screen.getByText('Bénéfice').parentElement).toHaveTextContent('4 300 DA');

    await choose(user, screen.getByLabelText('Paiements'), 'En retard');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/sales`).at(-1)?.params).toMatchObject({ payment_status: 'overdue' })
    );
  });

  it('ne montre pas le bénéfice à un rôle qui ne voit pas les coûts', async () => {
    fakeApi({
      ...routes(['view_sales']),
      [`GET ${WS}/sales`]: {
        body: {
          ...paginated([withoutCosts(sale())]),
          totals: { ...TOTALS, gross_profit: undefined },
        },
      },
    });
    renderApp('/sales');
    expect(await screen.findByRole('link', { name: 'Bazar El Baraka' })).toBeInTheDocument();
    expect(screen.queryByText('Bénéfice')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nouvelle vente' })).not.toBeInTheDocument();
  });
});

describe('nouvelle vente', () => {
  it('vend au comptant : stock, bénéfice prévu au coût exact, paiement immédiat', async () => {
    const api = fakeApi({ ...routes(), [`POST ${WS}/sales`]: { body: { data: sale() } } });
    const { user } = renderApp('/sales/new');

    await fillLine(user, '120', '100');
    expect(await screen.findByText('En stock : 140 pcs')).toBeInTheDocument();
    // 100 pièces à 62,5 puis 20 à 72,5 : 7 700 DA de coût pour 12 000 DA de vente
    expect(screen.getAllByText('Bénéfice : 4 300 DA · 35,8 % du prix de vente')).toHaveLength(2);
    // Un seul dépôt : rien à choisir
    expect(screen.queryByLabelText('Dépôt')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    await waitFor(() => expect(currentPath()).toBe('/sales/sale-1'));
    const body = api.to(`POST ${WS}/sales`)[0]?.body;
    expect(body).toMatchObject({
      status: 'confirmed',
      customer_id: null,
      warehouse_id: null,
      due_date: null,
      payment: { payment_method_id: 'pm-cash', amount: '12000.000000' },
      items: [{ product_id: 'prd-1', unit_id: 'unit-pcs', quantity: '120', unit_price: '100' }],
    });
    expect(body).not.toHaveProperty('code');
  });

  it('partage le stock entre deux lignes du même produit et signale ce qui manque', async () => {
    fakeApi(routes());
    const { user } = renderApp('/sales/new');
    await fillLine(user, '100', '100');
    await user.click(screen.getByRole('button', { name: 'Ajouter un produit' }));
    await user.type(screen.getByRole('combobox', { name: 'Produit 2' }), 'mon');
    await user.click(await screen.findByRole('option', { name: /Montre/ }));
    const [, quantity] = screen.getAllByLabelText('Quantité');
    const [, price] = screen.getAllByLabelText('Prix (DA)');
    if (!quantity || !price) throw new Error('Deuxième ligne absente');
    // Signalé dès la quantité, avant même le prix
    await user.type(quantity, '41');
    expect(
      await screen.findByText('Il n’y en a pas assez : 140 pcs en stock.')
    ).toBeInTheDocument();
    await user.type(quantity, '{Backspace}0');
    expect(screen.queryByText(/pas assez/)).not.toBeInTheDocument();
    await user.type(price, '70');
    // Il ne reste que des pièces à 72,5 pour cette ligne
    expect(await screen.findByText('Vente à perte : -100 DA')).toBeInTheDocument();
    await user.type(quantity, '1');
    expect(
      await screen.findByText('Il n’y en a pas assez : 140 pcs en stock.')
    ).toBeInTheDocument();
  });

  it('propose le dernier prix fait à ce client', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/hint`]: ({ params }) => ({
        body: {
          data: saleHint({
            last_sale: soldLine({ price_per_base_unit: '110.000000' }),
            last_sale_to_customer: params.customer_id ? soldLine() : null,
          }),
        },
      }),
    });
    const { user } = renderApp('/sales/new?customer_id=cus-1');
    await user.type(await screen.findByRole('combobox', { name: 'Produit 1' }), 'mon');
    await user.click(await screen.findByRole('option', { name: /Montre/ }));

    expect(
      await screen.findByText('Dernier prix à ce client : 100 DA / pcs (20 déc. 2026)')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reprendre ce prix' }));
    expect(screen.getByLabelText('Prix (DA)')).toHaveValue('100');

    // Dans la même unité que la dernière vente, le prix du carton revient tel quel
    await choose(user, screen.getByLabelText('Unité'), 'unit-ctn');
    await user.click(await screen.findByRole('button', { name: 'Reprendre ce prix' }));
    expect(screen.getByLabelText('Prix (DA)')).toHaveValue('4000');

    await choose(user, screen.getByLabelText('Client'), '');
    expect(
      await screen.findByText('Dernier prix : 4 000 DA / ctn (20 déc. 2026)')
    ).toBeInTheDocument();
    expect(api.to(`GET ${WS}/sales/hint`).at(-1)?.params.customer_id).toBeUndefined();
  });

  it('propose le prix décidé, suit l’unité, et respecte ce qui est saisi', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/sales/hint`]: {
        body: {
          data: saleHint({
            prices: [
              { unit_id: 'unit-pcs', price: '550.000000' },
              { unit_id: 'unit-ctn', price: '20900.000000' },
            ],
          }),
        },
      },
    });
    const { user } = renderApp('/sales/new');
    await user.type(await screen.findByRole('combobox', { name: 'Produit 1' }), 'mon');
    await user.click(await screen.findByRole('option', { name: /Montre/ }));
    const price = screen.getByLabelText('Prix (DA)');
    await waitFor(() => expect(price).toHaveValue('550'));
    expect(screen.getByText('Votre prix : 550 DA / pcs')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reprendre ce prix' })).not.toBeInTheDocument();

    const unit = screen.getByLabelText('Unité');
    await choose(user, unit, 'unit-ctn');
    await waitFor(() => expect(price).toHaveValue('20900'));
    // Sans prix à la douzaine, celui de la pièce s'applique, compté à la pièce
    await choose(user, unit, 'unit-dz');
    await waitFor(() => expect(price).toHaveValue('550'));
    expect(screen.getByLabelText('Ce prix vaut')).toHaveAttribute('data-value', 'base');

    // Effacé, il ne revient pas de lui-même ; remplacé, il ne bouge plus
    await user.clear(price);
    expect(price).toHaveValue('');
    await user.type(price, '600');
    await choose(user, unit, 'unit-pcs');
    expect(price).toHaveValue('600');
    await user.click(await screen.findByRole('button', { name: 'Reprendre ce prix' }));
    expect(price).toHaveValue('550');
  });

  it('refuse un crédit sans client et prévient quand le plafond est dépassé', async () => {
    const api = fakeApi({ ...routes(), [`POST ${WS}/sales`]: { body: { data: sale() } } });
    const { user } = renderApp('/sales/new');
    await fillLine(user, '120', '200');
    await user.click(screen.getByLabelText('Il paie une partie'));
    await user.type(screen.getByLabelText('Montant reçu'), '1 000');
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    expect(screen.getByLabelText('Client')).toBeInvalid();
    expect(api.to(`POST ${WS}/sales`)).toHaveLength(0);

    // Il doit déjà 30 000 DA : 23 000 de plus dépassent son plafond de 50 000, sans bloquer
    await choose(user, screen.getByLabelText('Client'), 'cus-1');
    expect(
      await screen.findByText(
        'Avec cette vente, Bazar El Baraka vous devra 53 000 DA. Son plafond est de 50 000 DA.'
      )
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Montant reçu'));
    await user.type(screen.getByLabelText('Montant reçu'), '24001');
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    expect(await screen.findByText('Ce montant dépasse le total de la vente.')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Il paiera plus tard'));
    await user.type(screen.getByLabelText('À payer avant le'), '2027-01-31');
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    await waitFor(() => expect(api.to(`POST ${WS}/sales`)).toHaveLength(1));
    const body = api.to(`POST ${WS}/sales`)[0]?.body;
    expect(body).toMatchObject({ customer_id: 'cus-1', due_date: '2027-01-31' });
    expect(body).not.toHaveProperty('payment');
  });

  it('ajoute un client sans quitter la vente', async () => {
    const added = customerOption({ id: 'cus-2', name: 'Samir', balance: '0.000000' });
    let options = [customerOption()];
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/customers/options`]: () => ({ body: { data: options } }),
      [`POST ${WS}/customers`]: () => {
        options = [...options, added];
        return { body: { data: customer({ id: 'cus-2', name: 'Samir' }) } };
      },
    });
    const { user } = renderApp('/sales/new');
    await user.click(await screen.findByRole('button', { name: 'Nouveau client' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nouveau client' });
    await user.type(within(dialog).getByLabelText('Nom'), 'Samir');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Client')).toHaveAttribute('data-value', 'cus-2')
    );
    expect(api.to(`POST ${WS}/customers`)[0]?.body).toMatchObject({
      name: 'Samir',
      phone: null,
      credit_limit: null,
    });
    // Le formulaire de la vente n'est pas parti avec celui du client
    expect(api.to(`POST ${WS}/sales`)).toHaveLength(0);
  });

  it('garde un brouillon sans demander de paiement, et montre où le stock manque', async () => {
    let refuse = true;
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/sales`]: () =>
        refuse
          ? {
              status: 422,
              body: { errors: { 'items.0.quantity': ['Il reste 140 en stock dans ce dépôt.'] } },
            }
          : { body: { data: sale({ status: 'draft', payment_status: null }) } },
    });
    const { user } = renderApp('/sales/new');
    await fillLine(user, '500', '100');
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    expect(await screen.findByText('Il reste 140 en stock dans ce dépôt.')).toBeInTheDocument();
    expect(screen.getByLabelText('Quantité')).toBeInvalid();

    refuse = false;
    await user.click(screen.getByLabelText('Il paiera plus tard'));
    await user.click(screen.getByRole('button', { name: 'Garder en brouillon' }));
    await waitFor(() => expect(currentPath()).toBe('/sales/sale-1'));
    const body = api.to(`POST ${WS}/sales`).at(-1)?.body;
    expect(body).toMatchObject({ status: 'draft', customer_id: null });
    expect(body).not.toHaveProperty('payment');
  });

  it('reprend un brouillon avec ses lignes et son dépôt', async () => {
    const draft = sale({
      status: 'draft',
      is_editable: true,
      payment_status: null,
      warehouse_id: 'wh-2',
      items: [saleItem({ quantity: '2.000000', discount_percentage: '10.000000' })],
    });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/warehouses`]: { body: { data: [warehouse(), SHOP] } },
      [`GET ${WS}/sales/sale-1`]: { body: { data: draft } },
      [`PUT ${WS}/sales/sale-1`]: { body: { data: sale() } },
    });
    const { user } = renderApp('/sales/sale-1/edit');
    expect(await screen.findByLabelText('Quantité')).toHaveValue('2');
    expect(screen.getByLabelText('Remise')).toHaveValue('10');
    expect(screen.getByLabelText('Dépôt')).toHaveAttribute('data-value', 'wh-2');
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/sales/sale-1`)).toHaveLength(1));
    expect(api.to(`PUT ${WS}/sales/sale-1`)[0]?.body).toMatchObject({
      status: 'confirmed',
      warehouse_id: 'wh-2',
      items: [{ id: 'line-1', discount_percentage: '10' }],
      payment: { amount: '7200.000000' },
    });
  });

  it('ne rouvre pas le formulaire d’une vente confirmée', async () => {
    fakeApi(routes());
    renderApp('/sales/sale-1/edit');
    expect(
      await screen.findByText('Cette vente est confirmée. Rouvrez-la pour la modifier.')
    ).toBeInTheDocument();
  });
});

describe('page d’une vente', () => {
  it('détaille le bénéfice et les arrivages sortis', async () => {
    fakeApi(routes());
    const { user } = renderApp('/sales/sale-1');
    const profit = await screen.findByRole('region', { name: 'Bénéfice de la vente' });
    expect(profit).toHaveTextContent('4 300 DA');
    expect(within(profit).getByText('Marge, sur le prix de vente').parentElement).toHaveTextContent(
      '35,83 %'
    );
    expect(within(profit).getByText('Bénéfice, sur le coût').parentElement).toHaveTextContent(
      '55,84 %'
    );
    const lines = screen.getByRole('region', { name: 'Marchandise' });
    await user.click(within(lines).getByText('Arrivages sortis (2)'));
    expect(lines).toHaveTextContent('20 pcs à 72,5 DA · PUR-0002');
    expect(within(lines).getByRole('link', { name: 'PUR-0002' })).toHaveAttribute(
      'href',
      '/purchases/pur-2'
    );
  });

  it('un employé voit la vente, sans coût ni action réservée', async () => {
    fakeApi({
      ...routes(['view_sales', 'create_sales']),
      [`GET ${WS}/sales/sale-1`]: { body: { data: withoutCosts(sale()) } },
    });
    renderApp('/sales/sale-1');
    expect(await screen.findByRole('heading', { name: 'VTE-0001' })).toBeInTheDocument();
    expect(screen.queryByText(/Bénéfice|Coût|Arrivages/)).not.toBeInTheDocument();
    for (const name of [
      'Encaisser',
      'Reprendre de la marchandise',
      'Rouvrir',
      'Annuler la vente',
      'Modifier client, échéance et remarques',
    ])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('encaisse le reste, puis annule un paiement avec un motif', async () => {
    let current = sale({ paid_amount: '3000.000000', balance_due: '9000.000000' });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: () => ({ body: { data: current } }),
      [`POST ${WS}/sales/sale-1/payments`]: () => {
        current = sale({
          payment_status: 'paid',
          paid_amount: '12000.000000',
          balance_due: '0.000000',
          payments: [salePayment({ amount: '9000.000000' })],
        });
        return { body: { data: current } };
      },
      [`POST ${WS}/sales/sale-1/payments/spay-1/cancel`]: apiError(409, 'HAS_REFUNDS'),
    });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Encaisser' }));
    const dialog = await screen.findByRole('dialog', { name: 'Encaisser' });
    expect(await within(dialog).findByLabelText('Montant reçu')).toHaveValue('9000');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/sales/sale-1/payments`)[0]?.body).toMatchObject({
      type: 'payment',
      amount: '9000',
      payment_method_id: 'pm-cash',
    });
    expect(screen.queryByRole('button', { name: 'Encaisser' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Annuler le paiement' }));
    await user.type(await screen.findByLabelText('Motif'), 'Erreur');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler le paiement' })
    );
    expect(
      await screen.findByText(/Une partie de ce paiement a été remboursée/)
    ).toBeInTheDocument();
  });

  it('reprend des pièces perdues, puis propose de rembourser', async () => {
    let current = sale({
      payment_status: 'paid',
      paid_amount: '12000.000000',
      balance_due: '0.000000',
      payments: [salePayment()],
    });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: () => ({ body: { data: current } }),
      [`POST ${WS}/sales/sale-1/returns`]: () => {
        current = {
          ...current,
          payment_status: 'refund_due',
          balance_due: '-400.000000',
          returned_amount: '400.000000',
          returns: [saleReturn()],
        };
        return { body: { data: current } };
      },
      [`POST ${WS}/sales/sale-1/payments`]: () => ({ body: { data: current } }),
    });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Reprendre de la marchandise' }));
    const dialog = await screen.findByRole('dialog', { name: 'Que rend le client ?' });
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le retour' }));
    expect(
      await within(dialog).findByText('Indiquez au moins une quantité rendue.')
    ).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Quantité rendue : Montre'), '4');
    await choose(user, within(dialog).getByLabelText('Unité'), 'unit-pcs');
    await user.click(within(dialog).getByLabelText('Peut être revendu : Montre'));
    expect(within(dialog).getByText(/leur coût reste à votre charge/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le retour' }));

    const refund = await screen.findByRole('dialog', { name: 'Rembourser' });
    expect(api.to(`POST ${WS}/sales/sale-1/returns`)[0]?.body).toMatchObject({
      reason: 'defective',
      warehouse_id: null,
      items: [{ sale_item_id: 'line-1', quantity: '4', unit_id: 'unit-pcs', restock: false }],
    });
    expect(await within(refund).findByLabelText('Montant rendu')).toHaveValue('400');
    await user.click(within(refund).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to(`POST ${WS}/sales/sale-1/payments`)[0]?.body).toMatchObject({
        type: 'refund',
        amount: '400',
      })
    );
    expect(screen.getByText('Vous devez 400 DA à ce client.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Retours' })).toHaveTextContent(
      'Montre · 4 pcs · non remis en stock'
    );
  });

  it('explique pourquoi une vente payée ne se rouvre pas, et annule avec un motif', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/sales/sale-1/status`]: ({ body }) =>
        body.status === 'draft'
          ? apiError(409, 'HAS_PAYMENTS')
          : {
              body: {
                data: sale({
                  status: 'cancelled',
                  payment_status: null,
                  cancelled_at: '2026-12-27T10:00:00Z',
                  cancelled_by: 'Amina Belkacem',
                  cancel_reason: 'Doublon',
                }),
              },
            },
    });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Rouvrir' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Rouvrir' })
    );
    expect(
      await screen.findByText('Des paiements sont enregistrés. Annulez-les d’abord.')
    ).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Annuler la vente' }));
    await user.type(await screen.findByLabelText('Motif'), 'Doublon');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler la vente' })
    );
    expect(
      await screen.findByText('Vente annulée par Amina Belkacem : Doublon')
    ).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/sales/sale-1/status`).at(-1)?.body).toEqual({
      status: 'cancelled',
      reason: 'Doublon',
    });
  });

  it('change le client et l’échéance d’une vente confirmée, rien d’autre', async () => {
    const api = fakeApi({ ...routes(), [`PUT ${WS}/sales/sale-1`]: { body: { data: sale() } } });
    const { user } = renderApp('/sales/sale-1');
    await user.click(
      await screen.findByRole('button', { name: 'Modifier client, échéance et remarques' })
    );
    const dialog = await screen.findByRole('dialog', { name: 'Modifier VTE-0001' });
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Client')).toHaveAttribute('data-value', 'cus-1')
    );
    await user.type(within(dialog).getByLabelText('À payer avant le'), '2027-01-15');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/sales/sale-1`)[0]?.body).toEqual({
        customer_id: 'cus-1',
        due_date: '2027-01-15',
        notes: null,
      })
    );
  });
});

describe('ailleurs dans l’application', () => {
  it('relie une sortie de stock et un retour à la vente', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/inventory/movements`]: {
        body: paginated([
          movement({
            id: 'm-1',
            type: 'out',
            source: { type: 'sale', id: 'sale-1', code: 'VTE-0001' },
            reason: null,
          }),
          movement({
            id: 'm-2',
            type: 'return',
            source: { type: 'return', id: 'sale-1', code: 'RET-0001' },
            quantity: '4.000000',
            reason: 'wrong_item',
          }),
        ]),
      },
    });
    renderApp('/inventory?tab=movements');
    for (const name of ['VTE-0001', 'RET-0001'])
      expect(await screen.findByRole('link', { name })).toHaveAttribute('href', '/sales/sale-1');
    expect(screen.getByText(/Mauvais article/)).toBeInTheDocument();
  });

  it('refuse la page des ventes à qui n’y a pas droit', async () => {
    fakeApi(routes(['view_products']));
    renderApp('/sales');
    expect(await screen.findByText(/Votre rôle ne donne pas accès/)).toBeInTheDocument();
  });
});
