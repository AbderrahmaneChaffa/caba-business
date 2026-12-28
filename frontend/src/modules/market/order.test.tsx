import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose } from '../../test/choose';
import { apiError, connectedRoutes, fakeApi } from '../../test/fakeApi';
import { offer } from '../../test/marketData';
import { cart, cartLine, cartStore, keptLine, trackedOrder } from '../../test/orderData';
import { currentPath, renderApp, resetBrowser } from '../../test/renderApp';
import { marketInfo } from '../../test/storeData';
import { useCartStore } from './useCart';
import { useWilaya } from './useWilaya';

const NUMBER = 'CM-7K2M-94QX';
const TRACK = `GET /market/orders/${NUMBER}`;

const visitor = (extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /platform': connectedRoutes()['GET /platform'] ?? { body: {} },
    'GET /market': { body: { data: marketInfo() } },
    'POST /market/cart': { body: { data: cart() } },
    ...extra,
  });

const fill = (lines = [keptLine()], wilaya = '16') => {
  useCartStore.setState({ lines, fulfilments: {} });
  useWilaya.setState({ wilaya });
};

beforeEach(() => {
  resetBrowser();
  fill([], '');
});

describe('panier', () => {
  it('demande le modèle avant d’ajouter, puis garde l’article choisi', async () => {
    const variant = {
      id: 'v-1',
      name: 'Noir',
      price: '2500.000000',
      regular_price: null,
      availability: 'in_stock' as const,
      left: null,
    };
    visitor({
      'GET /market/listings/montre': {
        body: {
          data: offer({
            slug: 'montre',
            variants: [variant, { ...variant, id: 'v-2', name: 'Bleu' }],
          }),
        },
      },
    });
    const { user } = renderApp('/market/p/montre');
    const add = await screen.findByRole('button', { name: 'Ajouter au panier' });
    await user.click(add);
    expect(await screen.findByText('Choisissez d’abord un modèle.')).toBeVisible();
    expect(useCartStore.getState().lines).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Noir' }));
    await user.click(screen.getByRole('button', { name: 'Un de plus : Montre classique' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter au panier' }));
    expect(useCartStore.getState().lines).toEqual([
      { listing_id: 'lst-1', variant_id: 'v-1', quantity: 2, title: 'Montre classique (Noir)' },
    ]);
    expect(screen.getByRole('link', { name: 'Panier, 2 articles' })).toBeInTheDocument();
  });

  it('n’envoie ni prix ni total, et ne perd aucun appui rapide sur « + »', async () => {
    fill();
    const api = visitor();
    const { user } = renderApp('/market/cart');
    const more = await screen.findByRole('button', { name: 'Un de plus : Montre classique' });
    await user.click(more);
    await user.click(more);
    await user.click(more);
    expect(screen.getByLabelText('Quantité : Montre classique')).toHaveValue('4');
    await waitFor(() =>
      expect(api.to('POST /market/cart').at(-1)?.body).toEqual({
        lines: [{ listing_id: 'lst-1', variant_id: null, quantity: 4 }],
        wilaya: '16',
        fulfilments: {},
      })
    );
    // Trois appuis, une seule lecture de plus
    expect(api.to('POST /market/cart').length).toBeLessThanOrEqual(3);
  });

  it('dit ce qui empêche de commander, et le règle d’un geste', async () => {
    fill([keptLine({ quantity: 5 }), keptLine({ listing_id: 'lst-9', title: 'Sac en cuir' })]);
    visitor({
      'POST /market/cart': {
        body: {
          data: cart({
            stores: [
              cartStore({
                lines: [cartLine({ quantity: 5, issue: 'limited', available: 2 })],
                is_ready: false,
              }),
            ],
            gone: [{ listing_id: 'lst-9', variant_id: null }],
            is_ready: false,
          }),
        },
      },
    });
    const { user } = renderApp('/market/cart');
    expect(await screen.findByText('Il n’en reste que 2.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Commander' })).toBeDisabled();
    expect(screen.getByText(/Un article n’est plus en vente : Sac en cuir/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'En prendre 2' }));
    await user.click(screen.getByRole('button', { name: 'Retirer du panier' }));
    expect(useCartStore.getState().lines).toEqual([keptLine({ quantity: 2 })]);
  });

  it('propose le retrait quand la boutique ne livre pas la wilaya', async () => {
    fill([keptLine()], '31');
    const api = visitor({
      'POST /market/cart': {
        body: {
          data: cart({
            stores: [cartStore({ delivery_fee: null, is_undeliverable: true, is_ready: false })],
            is_ready: false,
          }),
        },
      },
    });
    const { user } = renderApp('/market/cart');
    expect(await screen.findByText(/Vous pouvez retirer vos articles sur place/)).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'Retrait à la boutique' }));
    await waitFor(() =>
      expect(api.to('POST /market/cart').at(-1)?.body.fulfilments).toEqual({
        'atelier-belkacem': 'pickup',
      })
    );
  });
});

describe('commande', () => {
  const placed = {
    number: NUMBER,
    total: '2900.000000',
    fulfilment: 'delivery',
    store: 'Atelier Belkacem',
    key: 'cle-secrete',
  };
  const complete = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.type(await screen.findByLabelText('Nom et prénom'), 'Yacine Haddad');
    await user.type(screen.getByLabelText('Téléphone'), '0661 22 33 44');
    await user.type(screen.getByLabelText('Adresse'), '3, rue de la Casbah');
    await user.click(screen.getByRole('button', { name: 'Confirmer la commande' }));
  };

  it('envoie le panier avec le total affiché, puis donne le numéro et vide le panier', async () => {
    fill();
    const api = visitor({ 'POST /market/orders': { status: 201, body: { data: [placed] } } });
    const { user } = renderApp('/market/checkout');
    await complete(user);

    expect(
      await screen.findByRole('heading', { name: 'Votre commande est envoyée' })
    ).toBeInTheDocument();
    expect(screen.getByText(NUMBER)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Suivre la commande' })).toHaveAttribute(
      'href',
      `/market/orders/${NUMBER}#cle-secrete`
    );
    const [request] = api.to('POST /market/orders');
    expect(request?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({
      lines: [{ listing_id: 'lst-1', variant_id: null, quantity: 1 }],
      wilaya: '16',
      fulfilments: {},
      contact_name: 'Yacine Haddad',
      contact_phone: '0661 22 33 44',
      contact_email: null,
      commune: null,
      address: '3, rue de la Casbah',
      note: null,
      locale: 'fr',
      expected_total: '2900.000000',
    });
    expect(useCartStore.getState().lines).toEqual([]);
  });

  it('montre le nouveau prix au lieu de commander, et réessaie avec la même clé', async () => {
    fill();
    let calls = 0;
    const api = visitor({
      'POST /market/cart': () => ({
        body: { data: cart(calls > 0 ? { total: '3100.000000', subtotal: '2700.000000' } : {}) },
      }),
      'POST /market/orders': () =>
        calls++ === 0
          ? apiError(409, 'CART_CHANGED')
          : { status: 201, body: { data: [{ ...placed, total: '3100.000000' }] } },
    });
    const { user } = renderApp('/market/checkout');
    await complete(user);
    expect(await screen.findByText(/Un prix ou une quantité vient de changer/)).toBeVisible();
    expect(await screen.findByText(/3.100 DA/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Confirmer la commande' }));
    await screen.findByRole('heading', { name: 'Votre commande est envoyée' });
    const [first, second] = api.to('POST /market/orders');
    expect(second?.body.expected_total).toBe('3100.000000');
    expect(second?.key).toBe(first?.key);
  });

  it('ne demande pas d’adresse pour un retrait', async () => {
    fill();
    const pickup = cartStore({
      fulfilment: 'pickup',
      payment_method: 'pay_at_pickup',
      delivery_fee: '0.000000',
    });
    visitor({ 'POST /market/cart': { body: { data: cart({ stores: [pickup] }) } } });
    renderApp('/market/checkout');
    expect(await screen.findByText('Vous payez à la boutique, au retrait.')).toBeVisible();
    expect(screen.queryByLabelText('Adresse')).not.toBeInTheDocument();
  });

  it('refuse un téléphone incomplet sans appeler l’API', async () => {
    fill();
    const api = visitor();
    const { user } = renderApp('/market/checkout');
    await user.type(await screen.findByLabelText('Téléphone'), '0661');
    await user.click(screen.getByRole('button', { name: 'Confirmer la commande' }));
    expect(await screen.findByText(/Écrivez un numéro complet/)).toBeVisible();
    expect(api.to('POST /market/orders')).toHaveLength(0);
  });

  it('se choisit une wilaya sans perdre ce qui est écrit', async () => {
    fill([keptLine()], '');
    visitor({
      'POST /market/cart': ({ body }) => ({
        body: {
          data: body.wilaya
            ? cart()
            : cart({
                stores: [cartStore({ delivery_fee: null, is_ready: false })],
                is_ready: false,
              }),
        },
      }),
    });
    const { user } = renderApp('/market/checkout');
    await user.type(await screen.findByLabelText('Nom et prénom'), 'Yacine');
    expect(screen.getByRole('button', { name: 'Confirmer la commande' })).toBeDisabled();
    await choose(user, screen.getByRole('combobox', { name: 'Wilaya' }), '16');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Confirmer la commande' })).toBeEnabled()
    );
    expect(screen.getByLabelText('Nom et prénom')).toHaveValue('Yacine');
  });
});

describe('suivi d’une commande', () => {
  it('retrouve la commande par son numéro et le téléphone, même quand Caba Market est fermé', async () => {
    const api = visitor({
      'GET /market': { body: { data: marketInfo({ is_open: false }) } },
      'POST /market/orders/find': ({ body }) =>
        body.phone === '0661 22 33 44'
          ? { body: { data: { number: NUMBER, key: 'cle-secrete' } } }
          : apiError(404, 'NOT_FOUND'),
      [TRACK]: { body: { data: trackedOrder() } },
    });
    const { user } = renderApp('/market/orders');
    await user.type(await screen.findByLabelText('Numéro de commande'), 'cm-7k2m-94qx');
    const phone = screen.getByLabelText('Téléphone');
    await user.type(phone, '0550 00 00 00');
    await user.click(screen.getByRole('button', { name: 'Voir la commande' }));
    expect(await screen.findByText(/Aucune commande ne porte ce numéro/)).toBeVisible();

    await user.clear(phone);
    await user.type(phone, '0661 22 33 44');
    await user.click(screen.getByRole('button', { name: 'Voir la commande' }));
    expect(await screen.findByRole('heading', { name: `Commande ${NUMBER}` })).toBeInTheDocument();
    expect(api.to(TRACK)[0]?.orderKey).toBe('cle-secrete');
    expect(currentPath()).toBe(`/market/orders/${NUMBER}`);
  });

  it('ne montre rien sans la clé : seulement le formulaire', async () => {
    const api = visitor();
    renderApp(`/market/orders/${NUMBER}`);
    expect(await screen.findByLabelText('Numéro de commande')).toHaveValue(NUMBER);
    expect(api.to(TRACK)).toHaveLength(0);
  });

  it('annonce les étapes à venir, et laisse annuler tant que la boutique n’a pas répondu', async () => {
    const cancelled = trackedOrder({
      status: 'cancelled',
      payment_status: null,
      can_cancel: false,
      expires_at: null,
      events: [
        { status: 'pending', actor: 'customer', at: '2026-12-28T09:00:00.000Z' },
        { status: 'cancelled', actor: 'customer', at: '2026-12-28T10:00:00.000Z' },
      ],
    });
    const api = visitor({
      [TRACK]: { body: { data: trackedOrder() } },
      [`POST /market/orders/${NUMBER}/cancel`]: { body: { data: cancelled } },
    });
    const { user } = renderApp(`/market/orders/${NUMBER}#cle-secrete`);
    const steps = within(await screen.findByRole('region', { name: 'Suivi' }));
    expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('En attente'),
      'Confirmée',
      'Expédiée',
      'Livrée',
    ]);

    await user.click(screen.getByRole('button', { name: 'Annuler la commande' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Annuler la commande' }));
    expect(await screen.findByText('Annulée à votre demande')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Annuler la commande' })).not.toBeInTheDocument();
    expect(api.to(`POST /market/orders/${NUMBER}/cancel`)[0]?.orderKey).toBe('cle-secrete');
  });

  it('dit pourquoi la boutique a refusé', async () => {
    visitor({
      [TRACK]: {
        body: {
          data: trackedOrder({
            status: 'refused',
            payment_status: null,
            status_reason: 'Article abîmé',
            can_cancel: false,
          }),
        },
      },
    });
    renderApp(`/market/orders/${NUMBER}#cle-secrete`);
    expect(await screen.findByText('Motif donné par la boutique : Article abîmé')).toBeVisible();
  });
});
