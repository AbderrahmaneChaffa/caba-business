import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { paginated, paymentMethod } from '../../test/catalogData';
import { claim } from '../../test/adminMarketData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { marketOrder } from '../../test/orderData';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { sale } from '../../test/saleData';
import { marketInfo, storeState } from '../../test/storeData';

const WS = '/workspaces/ws-1';
const ORDER = `${WS}/store/orders/ord-1`;
const SELLER = [
  'view_market_orders',
  'manage_market_orders',
  'view_sales',
  'edit_sales',
  'manage_sale_payments',
];
const SALE = {
  id: 'sale-1',
  code: 'VTE-0001',
  status: 'confirmed',
  paid_amount: '0.000000',
  balance_due: '2900.000000',
};
const accepted = (overrides: Parameters<typeof marketOrder>[0] = {}) =>
  marketOrder({
    status: 'confirmed',
    expires_at: null,
    next_statuses: ['preparing', 'ready', 'shipped', 'delivered', 'cancelled'],
    sale: SALE,
    ...overrides,
  });

const routes = (order = marketOrder(), permissions = SELLER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  'GET /market': { body: { data: marketInfo() } },
  [`GET ${WS}/store`]: { body: { data: storeState() } },
  [`GET ${WS}/store/orders`]: {
    body: {
      ...paginated([marketOrder({ items_count: 1 })]),
      counts: { pending: 1, open: 2, to_collect: 3, done: 9, claims: 0 },
    },
  },
  [`GET ${ORDER}`]: { body: { data: order } },
  [`GET ${WS}/payment-methods`]: {
    body: { data: [paymentMethod({ id: 'pm-cash', type: 'cash' })] },
  },
});

describe('commandes de la boutique', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('ouvre sur ce qui attend une réponse ; une recherche porte sur toutes les commandes', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/store/orders');
    expect(await screen.findByRole('link', { name: 'Yacine Haddad' })).toBeInTheDocument();
    expect(currentPath()).toBe('/store');
    expect(screen.getByRole('button', { name: 'À traiter 1' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(api.to(`GET ${WS}/store/orders`)[0]?.params).toMatchObject({ group: 'pending' });

    await user.type(screen.getByRole('searchbox'), '0661');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/store/orders`).at(-1)?.params.search).toBe('0661')
    );
    expect(api.to(`GET ${WS}/store/orders`).at(-1)?.params.group).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Toutes' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('retrouve les commandes livrées qui restent à encaisser, avec ce qu’il manque', async () => {
    const counts = { pending: 1, open: 2, to_collect: 3, done: 9, claims: 0 };
    const late = accepted({
      status: 'delivered',
      next_statuses: [],
      payment_status: 'partial',
      sale: { ...SALE, paid_amount: '1000.000000', balance_due: '1900.000000' },
    });
    fakeApi({
      ...routes(),
      [`GET ${WS}/store/orders`]: ({ params }) => ({
        body: { ...paginated(params.group === 'to_collect' ? [late] : []), counts },
      }),
    });
    const { user } = renderApp('/store/orders');
    await user.click(await screen.findByRole('button', { name: 'À encaisser 3' }));
    expect(await screen.findByText(/Reste à encaisser/)).toHaveTextContent(/1\s900/);
  });

  it('accepte une commande, puis montre l’étape suivante', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${ORDER}/status`]: { body: { data: accepted() } },
    });
    const { user } = renderApp('/store/orders/ord-1');
    await user.click(await screen.findByRole('button', { name: 'Accepter' }));
    expect(await screen.findByRole('button', { name: 'Préparer' })).toBeInTheDocument();
    expect(api.to(`PUT ${ORDER}/status`)[0]?.body).toEqual({ status: 'confirmed' });
    expect(
      screen.getByRole('link', { name: 'Enregistrer un paiement ou un retour' })
    ).toHaveAttribute('href', '/sales/sale-1');
  });

  it('demande un motif pour refuser', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${ORDER}/status`]: {
        body: {
          data: marketOrder({
            status: 'refused',
            next_statuses: [],
            payment_status: null,
            status_reason: 'Plus en stock',
          }),
        },
      },
    });
    const { user } = renderApp('/store/orders/ord-1');
    await user.click(await screen.findByRole('button', { name: 'Refuser' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Refuser' }));
    expect(api.to(`PUT ${ORDER}/status`)).toHaveLength(0);
    await user.type(dialog.getByLabelText('Motif'), 'Plus en stock');
    await user.click(dialog.getByRole('button', { name: 'Refuser' }));
    expect(await screen.findByText('Motif donné par la boutique : Plus en stock')).toBeVisible();
    expect(api.to(`PUT ${ORDER}/status`)[0]?.body).toEqual({
      status: 'refused',
      reason: 'Plus en stock',
    });
  });

  it('expédie avec le colis, puis enregistre la remise et l’argent reçu', async () => {
    const shipped = accepted({ status: 'shipped', next_statuses: ['delivered', 'cancelled'] });
    const api = fakeApi({
      ...routes(accepted()),
      [`PUT ${ORDER}/status`]: ({ body }) => ({
        body: {
          data:
            body.status === 'shipped'
              ? shipped
              : accepted({ status: 'delivered', next_statuses: [], payment_status: 'paid' }),
        },
      }),
    });
    const { user } = renderApp('/store/orders/ord-1');
    await user.click(await screen.findByRole('button', { name: 'Autre étape' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Marquer expédiée' }));
    let dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Transporteur (facultatif)'), 'Yalidine');
    await user.click(dialog.getByRole('button', { name: 'Marquer expédiée' }));

    await user.click(await screen.findByRole('button', { name: 'Marquer livrée' }));
    dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByLabelText('Montant reçu')).toHaveValue('2900');
    await user.click(dialog.getByRole('button', { name: 'Marquer livrée' }));
    await waitFor(() => expect(api.to(`PUT ${ORDER}/status`)).toHaveLength(2));
    const [first, second] = api.to(`PUT ${ORDER}/status`);
    expect(first?.body).toEqual({ status: 'shipped', carrier: 'Yalidine', tracking_number: null });
    expect(second?.body).toMatchObject({
      status: 'delivered',
      payment: { amount: '2900', payment_method_id: 'pm-cash' },
    });
  });

  it('relit la commande quand l’acheteur l’a annulée entre-temps', async () => {
    let isCancelled = false;
    fakeApi({
      ...routes(),
      [`GET ${ORDER}`]: () => ({
        body: {
          data: isCancelled
            ? marketOrder({ status: 'cancelled', next_statuses: [], payment_status: null })
            : marketOrder(),
        },
      }),
      [`PUT ${ORDER}/status`]: () => {
        isCancelled = true;
        return apiError(409, 'INVALID_TRANSITION');
      },
    });
    const { user } = renderApp('/store/orders/ord-1');
    await user.click(await screen.findByRole('button', { name: 'Accepter' }));
    expect(await screen.findByText('Annulée')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument();
  });

  it('se lit sans rien changer pour qui ne fait que consulter', async () => {
    fakeApi(routes(marketOrder(), ['view_market_orders']));
    renderApp('/store/orders/ord-1');
    expect(await screen.findByRole('heading', { name: 'Commande CM-7K2M-94QX' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument();
  });

  it('renvoie d’une vente vers sa commande, sans laisser changer son état', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: {
        body: {
          data: sale({
            source: 'market',
            next_statuses: [],
            market_order: { id: 'ord-1', number: 'CM-7K2M-94QX', status: 'confirmed' },
          }),
        },
      },
    });
    renderApp('/sales/sale-1');
    expect(await screen.findByRole('link', { name: 'Voir la commande' })).toHaveAttribute(
      'href',
      '/store/orders/ord-1'
    );
    expect(screen.queryByRole('button', { name: 'Annuler la vente' })).not.toBeInTheDocument();
  });

  it('montre une réclamation et y répond ; une lecture seule n’a pas de champ', async () => {
    const order = accepted({ status: 'delivered', next_statuses: [], claim: claim() });
    const api = fakeApi({
      ...routes(order),
      [`GET ${WS}/store/orders`]: {
        body: {
          ...paginated([marketOrder({ items_count: 1, has_open_claim: true })]),
          counts: { pending: 0, open: 0, to_collect: 0, done: 9, claims: 1 },
        },
      },
      [`POST ${ORDER}/claim/messages`]: ({ body }) => ({
        body: {
          data: {
            ...order,
            claim: claim({
              messages: [
                ...claim().messages,
                { author: 'merchant', body: String(body.message), at: '2026-12-27T12:00:00Z' },
              ],
            }),
          },
        },
      }),
    });
    const { user } = renderApp('/store?tab=orders');
    await user.click(await screen.findByRole('button', { name: /Réclamations\s*1/ }));
    await waitFor(() =>
      expect(api.to(`GET ${WS}/store/orders`).at(-1)?.params).toMatchObject({ group: 'claims' })
    );
    expect(await screen.findByText('Réclamation ouverte')).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Yacine Haddad' }));

    const section = within(await screen.findByRole('region', { name: 'Réclamation' }));
    expect(section.getByText('Article abîmé ou en panne')).toBeVisible();
    expect(section.getByText('L’acheteur')).toBeVisible();
    await user.type(section.getByLabelText('Votre réponse'), 'Nous vous rappelons.');
    await user.click(section.getByRole('button', { name: 'Envoyer' }));
    expect(await section.findByText('Nous vous rappelons.')).toBeVisible();
    expect(section.getAllByText('Vous')).toHaveLength(2);
  });

  it('laisse lire une réclamation sans y répondre à qui ne gère pas les commandes', async () => {
    fakeApi(routes(accepted({ claim: claim() }), ['view_market_orders']));
    renderApp('/store/orders/ord-1');
    expect(await screen.findByText('Le verre est fêlé.')).toBeVisible();
    expect(screen.queryByLabelText('Votre réponse')).toBeNull();
  });
});
