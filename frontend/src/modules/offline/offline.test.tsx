import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../../services/api';
import { answerStore, draftStore } from '../../services/offline/store';
import {
  CURRENCIES,
  UNITS,
  expense,
  expenseCategory,
  paginated,
  product,
  purchase,
} from '../../test/catalogData';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makeUser,
  makeWorkspace,
  type Reply,
} from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const STAFF = [
  'view_trips',
  'view_suppliers',
  'view_products',
  'view_purchases',
  'create_purchases',
  'view_expenses',
  'create_expenses',
];

const routes = (): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions: STAFF })] } },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/expense-categories`]: { body: { data: [expenseCategory()] } },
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
  [`GET ${WS}/products/options`]: {
    body: {
      data: [product(), product({ id: 'prd-2', code: 'PRD-0002', name: 'Écharpe', name_ar: null })],
    },
  },
  [`GET ${WS}/purchases`]: { body: paginated([purchase()]) },
  [`GET ${WS}/exchange-rates/suggest`]: {
    body: { data: { rate: '250.00000000', origin: 'latest', official_rate: null } },
  },
  [`GET ${WS}/expenses/exp-1`]: { body: { data: expense() } },
  [`GET ${WS}/expenses/exp-1/documents`]: { body: { data: [] } },
});

let online = true;
const connection = (state: boolean) =>
  act(() => {
    online = state;
    window.dispatchEvent(new Event(state ? 'online' : 'offline'));
  });

type User = ReturnType<typeof renderApp>['user'];
const enterExpense = async (user: User, amount: string) => {
  await choose(user, await screen.findByLabelText('Catégorie'), 'cat-travel');
  await user.type(screen.getByLabelText('Montant'), amount);
  await user.click(screen.getByRole('button', { name: 'Envoyer pour approbation' }));
};
/** Saisie affichée sur la page « Hors connexion ». */
const card = async (text: string | RegExp) =>
  within((await screen.findByText(text, { selector: 'p.font-medium' })).closest('li')!);

beforeEach(async () => {
  online = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  resetBrowser();
  await answerStore.clear();
  for (const user of ['user-1', 'user-2'])
    for (const { id } of await draftStore.ofUser(user)) await draftStore.remove(id);
  openSession();
});

describe('saisie hors connexion', () => {
  it('garde une dépense saisie pendant une coupure, puis l’envoie une seule fois', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses`]: { status: 201, body: { data: expense() } },
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');
    await screen.findByLabelText('Catégorie');
    connection(false);

    expect(await screen.findByText(/Vous pouvez saisir un achat ou une dépense/)).toBeVisible();
    await choose(user, screen.getByLabelText('Devise'), 'cur-USD');
    expect(screen.getByText(/le taux connu à cette date sera appliqué à l’envoi/)).toBeVisible();
    await enterExpense(user, '120,50');

    await waitFor(() => expect(currentPath()).toBe('/offline'));
    const waiting = await card(/^Dépense · /);
    expect(waiting.getByText(/120,50\sUSD/)).toBeInTheDocument();
    expect(waiting.getByText('En attente')).toBeInTheDocument();
    expect(screen.getByText('1 saisie à envoyer')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/expenses`)).toHaveLength(0);

    connection(true);
    expect(await screen.findByText('1 saisie enregistrée sur le serveur.')).toBeInTheDocument();
    const sent = await card(/^Dépense · /);
    expect(sent.getByRole('link', { name: 'Ouvrir EXP-0001' })).toHaveAttribute(
      'href',
      '/expenses/exp-1'
    );
    const [request, ...others] = api.to(`POST ${WS}/expenses`);
    expect(others).toHaveLength(0);
    expect(request?.key).toMatch(UUID);
    expect(request?.body).toMatchObject({
      amount: '120.50',
      currency_id: 'cur-USD',
      exchange_rate: null,
      trip_id: 'trip-1',
    });
    // Une fois sur le serveur, le détail quitte l'appareil
    const [kept] = await draftStore.ofUser('user-1');
    expect(kept).toMatchObject({ state: 'sent', payload: {}, values: {} });
  });

  it('réponse perdue : la même saisie repart avec le même identifiant', async () => {
    let answer: Reply = 'network-error';
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses`]: () => answer,
    });
    const { user } = renderApp('/expenses/new');
    await enterExpense(user, '15');

    await waitFor(() => expect(currentPath()).toBe('/offline'));
    // L'application réessaie seule aussitôt : ce deuxième envoi échoue aussi, avant que le serveur revienne
    await waitFor(() => expect(api.to(`POST ${WS}/expenses`)).toHaveLength(2));
    answer = { status: 201, body: { data: expense() } };
    await user.click(await screen.findByRole('button', { name: 'Envoyer maintenant' }));
    expect(await screen.findByRole('link', { name: 'Ouvrir EXP-0001' })).toBeInTheDocument();

    const requests = api.to(`POST ${WS}/expenses`);
    expect(requests).toHaveLength(3);
    expect(new Set(requests.map(({ key }) => key)).size).toBe(1);
    expect(new Set(requests.map(({ body }) => JSON.stringify(body))).size).toBe(1);
  });

  it('un appareil personnel rouvre l’application sans connexion et y cherche un produit', async () => {
    openSession(true);
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/purchases`]: { status: 201, body: { data: purchase() } },
    });
    const first = renderApp('/offline');
    expect(await screen.findByText(/Cet appareil est prêt/)).toBeInTheDocument();
    expect(api.to(`GET ${WS}/products/options`)[0]?.params).toEqual({ recent: 500 });
    first.unmount();

    // Application fermée puis rouverte : plus rien en mémoire
    queryClient.clear();
    connection(false);
    const before = api.requests.length;
    const { user } = renderApp('/purchases/new');
    await choose(user, await screen.findByLabelText('Fournisseur'), 'sup-1');
    await user.type(screen.getByRole('combobox', { name: 'Produit 1' }), 'echar');
    await user.click(await screen.findByRole('option', { name: /Écharpe/ }));
    expect(screen.queryByRole('option', { name: /Montre/ })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Quantité'), '10');
    await user.type(screen.getByLabelText('Prix (EUR)'), '2,50');
    await user.click(screen.getByRole('button', { name: 'Enregistrer la commande' }));
    await waitFor(() => expect(currentPath()).toBe('/offline'));
    expect(api.requests).toHaveLength(before);

    // Rouverte, la saisie est complète ; corrigée, elle remplace la première
    await user.click(
      (await card('Achat · Yiwu Trading')).getByRole('button', { name: 'Modifier' })
    );
    expect(await screen.findByRole('combobox', { name: 'Produit 1' })).toHaveValue(
      'Écharpe (PRD-0002)'
    );
    await user.clear(screen.getByLabelText('Quantité'));
    await user.type(screen.getByLabelText('Quantité'), '12');
    await user.click(screen.getByRole('button', { name: 'Enregistrer la commande' }));
    await waitFor(() => expect(currentPath()).toBe('/offline'));
    expect(await draftStore.ofUser('user-1')).toHaveLength(1);

    connection(true);
    await waitFor(() => expect(api.to(`POST ${WS}/purchases`)).toHaveLength(1));
    expect(api.to(`POST ${WS}/purchases`)[0]?.body).toMatchObject({
      status: 'ordered',
      supplier_id: 'sup-1',
      items: [{ product_id: 'prd-2', quantity: '12', unit_price: '2.50' }],
    });
  });

  it('sur un appareil partagé, rien n’est gardé et l’application le dit', async () => {
    fakeApi(routes());
    const first = renderApp('/offline');
    expect(await screen.findByText(/en cochant « Se souvenir de moi/)).toBeInTheDocument();
    first.unmount();
    queryClient.clear();
    connection(false);
    renderApp('/offline');
    expect(await screen.findByText(/ne sont pas sur cet appareil/)).toBeInTheDocument();
  });

  it('une page sans données gardées annonce qu’elle attend le réseau', async () => {
    fakeApi(routes());
    renderApp('/offline');
    await screen.findByText('Rien à envoyer');
    connection(false);
    await act(async () => {
      window.history.pushState(null, '', '/expenses');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText(/Cette page a besoin d’une connexion/)).toBeInTheDocument();
  });

  it('une saisie refusée se corrige, puis part', async () => {
    let refuse = true;
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/expenses`]: () =>
        refuse
          ? { status: 422, body: { errors: { trip_id: ['Ce voyage est annulé.'] } } }
          : { status: 201, body: { data: expense() } },
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');
    await screen.findByLabelText('Catégorie');
    connection(false);
    await enterExpense(user, '80');
    await waitFor(() => expect(currentPath()).toBe('/offline'));
    connection(true);

    const refused = await card(/^Dépense · /);
    expect(
      await refused.findByText('Le serveur l’a refusée : Ce voyage est annulé.')
    ).toBeInTheDocument();
    expect(screen.getByText('1 saisie attend votre décision')).toBeInTheDocument();
    await user.click(refused.getByRole('button', { name: 'Corriger' }));
    expect(await screen.findByLabelText('Montant')).toHaveValue('80');
    await choose(user, screen.getByLabelText('Voyage'), '');
    refuse = false;
    await user.click(screen.getByRole('button', { name: 'Envoyer pour approbation' }));

    await waitFor(() => expect(currentPath()).toBe('/expenses/exp-1'));
    const requests = api.to(`POST ${WS}/expenses`);
    expect(requests.at(-1)?.body).toMatchObject({ amount: '80', trip_id: null });
    expect(requests.at(-1)?.key).toBe(requests[0]?.key);
    expect(await draftStore.ofUser('user-1')).toHaveLength(0);
  });

  it('montre l’écart avec ce que le serveur a déjà, et laisse choisir', async () => {
    let answer: Reply = apiError(409, 'ALREADY_RECORDED', {
      record: { id: 'exp-1', code: 'EXP-0001' },
    });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/expenses/exp-1`]: {
        body: { data: expense({ amount: '120.000000', vendor: null, notes: null }) },
      },
      [`POST ${WS}/expenses`]: () => answer,
    });
    const { user } = renderApp('/expenses/new?trip_id=trip-1');
    await enterExpense(user, '150');

    await waitFor(() => expect(currentPath()).toBe('/offline'));
    const conflict = await card(/^Dépense · /);
    expect(await conflict.findByRole('row', { name: /^Montant/ })).toHaveTextContent(
      /120 EUR.*150 EUR/
    );
    expect(conflict.queryByRole('row', { name: /^Voyage/ })).not.toBeInTheDocument();

    answer = { status: 201, body: { data: expense({ id: 'exp-2', code: 'EXP-0002' }) } };
    await user.click(conflict.getByRole('button', { name: 'Enregistrer aussi la mienne' }));
    expect(await screen.findByRole('link', { name: 'Ouvrir EXP-0002' })).toBeInTheDocument();
    const [refused, accepted] = api.to(`POST ${WS}/expenses`);
    expect(accepted?.body).toEqual(refused?.body);
    expect(accepted?.key).not.toBe(refused?.key);
  });

  it('prévient avant la déconnexion ; la saisie reste à son auteur', async () => {
    openSession(true);
    let account = makeUser();
    fakeApi({
      ...routes(),
      'GET /user': () => ({ body: { user: account } }),
      'POST /auth/logout': {},
      [`POST ${WS}/expenses`]: 'network-error',
    });
    const first = renderApp('/expenses/new');
    await enterExpense(first.user, '15');
    await waitFor(() => expect(currentPath()).toBe('/offline'));
    await waitFor(async () => expect(await answerStore.get('["auth","user"]')).toBeDefined());

    await first.user.click(screen.getByRole('button', { name: /Amina Belkacem/ }));
    await first.user.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/Une saisie n’est pas encore envoyée/)).toBeInTheDocument();
    await first.user.click(dialog.getByRole('button', { name: 'Se déconnecter' }));
    await waitFor(() => expect(currentPath()).toBe('/login'));
    // Les listes de l'espace sont effacées, la saisie non
    expect(await answerStore.get('["auth","user"]')).toBeUndefined();
    expect(await draftStore.ofUser('user-1')).toHaveLength(1);
    first.unmount();

    account = makeUser({ id: 'user-2', name: 'Karim' });
    queryClient.clear();
    openSession();
    renderApp('/offline');
    expect(await screen.findByText('Rien à envoyer')).toBeInTheDocument();
  });

  it('un paiement renvoyé après une réponse perdue garde sa clé', async () => {
    let answer: Reply = 'network-error';
    const api = fakeApi({
      ...routes(),
      'GET /workspaces': {
        body: {
          workspaces: [makeWorkspace({ permissions: [...STAFF, 'manage_purchase_payments'] })],
        },
      },
      [`GET ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
      [`GET ${WS}/purchases/pur-1/documents`]: { body: { data: [] } },
      [`GET ${WS}/purchases/pur-1/receptions`]: { body: { data: [] } },
      [`GET ${WS}/payment-methods`]: {
        body: {
          data: [{ id: 'pm-1', name: 'Espèces', slug: 'cash', type: 'cash', is_active: true }],
        },
      },
      [`POST ${WS}/purchases/pur-1/payments`]: () => answer,
    });
    const { user } = renderApp('/purchases/pur-1');
    const pay = async () => {
      await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    };
    await user.click(await screen.findByRole('button', { name: 'Ajouter un paiement' }));
    await choose(user, await screen.findByLabelText('Moyen de paiement'), 'pm-1');
    await pay();
    expect(await screen.findByText(/Le serveur ne répond pas/)).toBeInTheDocument();
    answer = { status: 201, body: { data: purchase() } };
    await pay();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const keys = api.to(`POST ${WS}/purchases/pur-1/payments`).map(({ key }) => key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(UUID);
    expect(keys[1]).toBe(keys[0]);
  });
});
