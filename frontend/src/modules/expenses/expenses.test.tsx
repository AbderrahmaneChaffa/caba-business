import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  allocationLine,
  expense,
  expenseCategory,
  paginated,
  purchase,
  trip,
  tripSummary,
} from '../../test/catalogData';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makeWorkspace,
  type FakeRequest,
} from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const VIEW = ['view_trips', 'view_purchases', 'view_products', 'view_expenses'];
const STAFF = [...VIEW, 'create_expenses', 'edit_expenses'];
const OWNER = [
  ...STAFF,
  'edit_products',
  'allocate_expenses',
  'approve_expenses',
  'delete_expenses',
];
const TOTALS = { count: 1, total_dzd: '30000', pending_dzd: '5000', unallocated_dzd: '0' };
const LINES = [
  allocationLine(),
  allocationLine({
    purchase_item_id: 'item-2',
    product: { id: 'prd-2', name: 'Bracelet', name_fr: null, name_ar: null },
  }),
];

/** Aperçu de l'API : parts égales, sauf au poids, qui manque pour un produit. */
const preview = ({ body }: FakeRequest) => {
  const missing = body.allocation_type === 'proportional_weight';
  const manual = body.allocation_type === 'manual';
  return {
    body: {
      data: {
        issue: missing ? 'missing_weight' : manual ? 'manual_outdated' : null,
        products: missing ? ['Bracelet'] : [],
        items: LINES.map((line) => ({
          ...line,
          amount: missing || manual ? null : '50000000.000000',
        })),
      },
    },
  };
};

const routes = (permissions = OWNER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/expense-categories`]: {
    body: {
      data: [
        expenseCategory(),
        expenseCategory({
          id: 'cat-freight',
          slug: 'transport-shipping',
          allocation_type: 'proportional_weight',
        }),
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
          currency_id: 'cur-EUR',
        },
      ],
    },
  },
  [`GET ${WS}/purchases`]: { body: paginated([purchase()]) },
  [`GET ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
  [`GET ${WS}/exchange-rates/suggest`]: {
    body: { data: { rate: '250.00000000', origin: 'trip_exchanges', official_rate: null } },
  },
  [`POST ${WS}/expenses/allocation-preview`]: preview,
  [`GET ${WS}/expenses`]: { body: { ...paginated([expense()]), totals: TOTALS } },
  [`GET ${WS}/expenses/exp-1`]: { body: { data: expense() } },
  [`GET ${WS}/expenses/exp-1/documents`]: { body: { data: [] } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('dépenses', () => {
  it('liste les dépenses et mène à celles qui attendent une approbation', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/expenses');

    const row = (await screen.findByRole('link', { name: 'Hôtel Pera' })).closest('tr');
    expect(row).toHaveTextContent(/120 EUR30\s000 DA/);
    expect(row).toHaveTextContent('Istanbul');
    expect(screen.queryByText('Pas encore réparties')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /5\s000 DA/ }));
    await waitFor(() =>
      expect(api.to(`GET ${WS}/expenses`).at(-1)?.params).toMatchObject({ status: 'submitted' })
    );
  });

  it('propose le taux du voyage et montre la part de chaque produit', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses`]: { status: 201, body: { data: expense() } },
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');

    await choose(user, await screen.findByLabelText('Catégorie'), 'cat-travel');
    expect(screen.getByLabelText('Devise')).toHaveAttribute('data-value', 'cur-EUR');
    await user.type(screen.getByLabelText('Montant'), '120,50');
    expect(await screen.findByText(/30\s125 DA/)).toBeInTheDocument();
    const shares = screen.getByRole('table', { name: 'Part de chaque produit' });
    expect(within(shares).getByRole('row', { name: /Montre/ })).toHaveTextContent('60,25 EUR50 %');
    // Le montant tapé ne relance pas l'aperçu : la limite de l'API ne tiendrait pas
    expect(api.to(`POST ${WS}/expenses/allocation-preview`)).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(currentPath()).toBe('/expenses/exp-1'));
    expect(api.to(`POST ${WS}/expenses`)[0]?.body).toMatchObject({
      amount: '120.50',
      exchange_rate: null,
      trip_id: 'trip-1',
      purchase_id: null,
      allocation_type: 'proportional_value',
    });
  });

  it('signale le poids manquant et laisse choisir une autre méthode', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses`]: {
        status: 422,
        body: { errors: { allocation_type: ['Il manque le poids de : Bracelet.'] } },
      },
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');

    // Le transport se répartit d'habitude au poids ; inconnu ici, la valeur est proposée à la place
    await choose(user, await screen.findByLabelText('Catégorie'), 'cat-freight');
    await waitFor(() =>
      expect(screen.getByLabelText('Répartir')).toHaveAttribute('data-value', 'proportional_value')
    );
    await choose(user, screen.getByLabelText('Répartir'), 'proportional_weight');
    expect(await screen.findByText('Bracelet', { selector: 'strong' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Compléter les fiches des produits' })
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Montant'), '10');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Il manque le poids de : Bracelet.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/expenses`)[0]?.body).toMatchObject({
      allocation_type: 'proportional_weight',
    });
  });

  it('laisse le serveur choisir la méthode si l’on enregistre avant d’avoir vu l’aperçu', async () => {
    let answer = () => {};
    const slow = new Promise<void>((resolve) => (answer = resolve));
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses/allocation-preview`]: async (request) => {
        await slow;
        return preview(request);
      },
      [`POST ${WS}/expenses`]: () => {
        answer();
        return { status: 201, body: { data: expense() } };
      },
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');

    await choose(user, await screen.findByLabelText('Catégorie'), 'cat-freight');
    await user.type(screen.getByLabelText('Montant'), '10');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(currentPath()).toBe('/expenses/exp-1'));
    // Imposer ici le poids ferait refuser la dépense si un produit n'a pas le sien
    expect(api.to(`POST ${WS}/expenses`)[0]?.body).not.toHaveProperty('allocation_type');
  });

  it('compte ce qui reste à répartir à la main', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/expenses/exp-1/allocation`]: { body: { data: expense() } },
    });
    const { user } = renderApp('/expenses/exp-1');

    await user.click(await screen.findByRole('button', { name: 'Modifier la répartition' }));
    const dialog = within(screen.getByRole('dialog'));
    await choose(user, dialog.getByLabelText('Répartir'), 'manual');
    await user.type(await dialog.findByLabelText('Part de Montre'), '100');
    expect(dialog.getByText('Reste à répartir')).toHaveTextContent('20 EUR');
    await user.type(dialog.getByLabelText('Part de Bracelet'), '30');
    expect(dialog.getByText('Réparti en trop')).toHaveTextContent('10 EUR');
    await user.clear(dialog.getByLabelText('Part de Bracelet'));
    await user.type(dialog.getByLabelText('Part de Bracelet'), '20');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`PUT ${WS}/expenses/exp-1/allocation`)[0]?.body).toEqual({
      allocation_type: 'manual',
      parts: [
        { purchase_item_id: 'item-1', amount: '100' },
        { purchase_item_id: 'item-2', amount: '20' },
      ],
    });
  });

  it('envoie pour approbation la saisie d’un employé, sans lui montrer la répartition', async () => {
    const api = fakeApi({
      ...routes(STAFF),
      [`POST ${WS}/expenses`]: { status: 201, body: { data: expense({ status: 'submitted' }) } },
    });
    const { user } = renderApp('/expenses/new?purchase_id=pur-1');

    // Depuis un achat, la dépense en reprend le voyage et la devise
    await waitFor(() =>
      expect(screen.getByLabelText('Achat concerné')).toHaveTextContent('Yiwu TradingPUR-0001')
    );
    expect(screen.getByLabelText('Achat concerné')).toHaveAttribute('data-value', 'pur-1');
    expect(screen.getByLabelText('Voyage')).toHaveAttribute('data-value', 'trip-1');
    expect(screen.getByLabelText('Devise')).toHaveAttribute('data-value', 'cur-EUR');
    expect(screen.queryByLabelText('Répartir')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Envoyer pour approbation' }));
    expect(await screen.findAllByText('Ce champ est obligatoire.')).toHaveLength(2);
    await choose(user, screen.getByLabelText('Catégorie'), 'cat-travel');
    await user.type(screen.getByLabelText('Montant'), '15');
    await user.click(screen.getByRole('button', { name: 'Envoyer pour approbation' }));
    await waitFor(() => expect(currentPath()).toBe('/expenses/exp-1'));
    const sent = api.to(`POST ${WS}/expenses`)[0]?.body;
    expect(sent).toMatchObject({ purchase_id: 'pur-1', amount: '15' });
    expect(sent).not.toHaveProperty('allocation_type');
    expect(api.to(`POST ${WS}/expenses/allocation-preview`)).toHaveLength(0);
  });

  it('approuve, refuse avec un motif et explique un refus du serveur', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/expenses/exp-1`]: { body: { data: expense({ status: 'submitted' }) } },
      [`PUT ${WS}/expenses/exp-1/approve`]: apiError(409, 'INVALID_TRANSITION'),
      [`PUT ${WS}/expenses/exp-1/reject`]: {
        body: {
          data: expense({
            status: 'rejected',
            rejected_by: 'Karim',
            rejection_reason: 'Reçu illisible',
          }),
        },
      },
    });
    const { user } = renderApp('/expenses/exp-1');

    await user.click(await screen.findByRole('button', { name: 'Approuver' }));
    expect(await screen.findByText(/a déjà changé/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refuser' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Motif'), 'Reçu illisible');
    await user.click(dialog.getByRole('button', { name: 'Refuser' }));
    expect(await screen.findByText('Refusée par Karim : Reçu illisible')).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/expenses/exp-1/reject`)[0]?.body).toEqual({
      reason: 'Reçu illisible',
    });
  });

  it('n’offre à chacun que les actions de son rôle', async () => {
    fakeApi(routes(VIEW));
    renderApp('/expenses/exp-1');
    expect(await screen.findByRole('heading', { name: 'Hôtel Pera' })).toBeInTheDocument();
    for (const name of ['Modifier', 'Modifier la répartition', 'Annuler la dépense']) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
    }
    expect(screen.getByRole('table')).toHaveTextContent(/Montre.*30\s000 DA75 DA \/ pcs/);
  });

  it('compare budget et dépenses de chaque catégorie du voyage', async () => {
    fakeApi({
      ...routes(['view_trips', 'view_expenses']),
      [`GET ${WS}/trips/trip-1`]: {
        body: {
          data: trip({
            budget_amount: '100000.000000',
            budgets: [
              {
                expense_category_id: 'cat-travel',
                category: expenseCategory(),
                budgeted_amount: '20000.000000',
                notes: null,
              },
            ],
          }),
        },
      },
      [`GET ${WS}/trips/trip-1/summary`]: {
        body: {
          data: tripSummary({
            purchases: { count: 1, total_dzd: '25000', balance_due_dzd: '0' },
            expenses: {
              count: 1,
              total_dzd: '30000',
              pending_dzd: '0',
              unallocated_dzd: '12000',
              by_category: [{ expense_category_id: 'cat-travel', total_dzd: '30000' }],
            },
            spent_dzd: '55000',
            remaining_dzd: '45000',
            used_percent: '55.00',
          }),
        },
      },
      [`GET ${WS}/currency-exchanges/summary`]: { body: { data: [] } },
      [`GET ${WS}/currency-exchanges`]: { body: paginated([]) },
      [`GET ${WS}/exchange-rates`]: { body: paginated([]) },
      [`GET ${WS}/trips/trip-1/documents`]: { body: { data: [] } },
    });
    renderApp('/trips/trip-1');

    const budget = await screen.findByRole('region', { name: 'Budget' });
    await waitFor(() => expect(budget).toHaveTextContent(/30\s000 DA sur 20\s000 DA/));
    expect(budget).toHaveTextContent(/autres frais25\s000 DA sur 80\s000 DA/);
    expect(within(budget).getByText(/12\s000 DA de dépenses ne sont pas/)).toBeInTheDocument();
    expect(within(budget).getByRole('link', { name: 'Voir' })).toHaveAttribute(
      'href',
      '/expenses?trip_id=trip-1&unallocated=1'
    );
  });
});
