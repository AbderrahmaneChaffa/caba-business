import { screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MyOrder, SavedAddress } from '../../../shared/types';
import { choose } from '../../../test/choose';
import { apiError, connectedRoutes, fakeApi, makeUser } from '../../../test/fakeApi';
import { cart, keptLine, trackedOrder } from '../../../test/orderData';
import { currentPath, openSession, renderApp, resetBrowser } from '../../../test/renderApp';
import { marketInfo } from '../../../test/storeData';
import { useCartStore } from '../useCart';
import { useWilaya } from '../useWilaya';

const buyer = makeUser({ account: 'customer', name: 'Yacine Haddad' });
const NUMBER = 'CM-7K2M-94QX';

const address = (overrides: Partial<SavedAddress> = {}): SavedAddress => ({
  id: 'adr-1',
  label: 'Maison',
  contact_name: 'Yacine Haddad',
  contact_phone: '0661 22 33 44',
  wilaya: 16,
  commune: 'Bab El Oued',
  address: '3, rue de la Casbah',
  is_default: true,
  ...overrides,
});
const office = address({
  id: 'adr-2',
  label: 'Bureau',
  contact_phone: '0550 00 11 22',
  wilaya: 31,
  commune: null,
  address: '8, boulevard Front de Mer',
  is_default: false,
});

const order = (overrides: Partial<MyOrder> = {}): MyOrder => ({
  number: NUMBER,
  key: 'cle-secrete',
  status: 'shipped',
  fulfilment: 'delivery',
  payment_status: 'pending',
  total: '2900.000000',
  created_at: '2026-12-28T09:00:00Z',
  store: { name: 'Belkacem Import', logo: null },
  items_count: 5,
  items: [
    { title: 'Montre classique', image: null },
    { title: 'Coque', image: null },
    { title: 'Sac', image: null },
  ],
  ...overrides,
});
const page = <T,>(data: T[]) => ({
  body: { data, meta: { current_page: 1, last_page: 1, per_page: 10, total: data.length } },
});

const market = (extra: Parameters<typeof fakeApi>[0] = {}, user = buyer) =>
  fakeApi({
    ...connectedRoutes(user),
    'GET /workspaces': { body: { workspaces: [] } },
    'GET /market': { body: { data: marketInfo() } },
    'POST /market/cart': { body: { data: cart() } },
    'GET /market/account/orders': page([order()]),
    'GET /market/account/addresses': { body: { data: [address(), office] } },
    ...extra,
  });

// Les pages du compte sont chargées à la demande : le premier test n'a pas à attendre leur import
beforeAll(
  () =>
    Promise.all([
      import('../MarketRoutes'),
      import('./AccountPage'),
      import('../../auth/Register'),
    ]),
  60_000
);

beforeEach(() => {
  resetBrowser();
  useCartStore.setState({ lines: [], fulfilments: {} });
  useWilaya.setState({ wilaya: '' });
});

describe('connexion d’un acheteur', () => {
  it('ouvre un compte sans espace de travail, et reste sur Caba Market', async () => {
    const unverified = { ...buyer, email_verified_at: null };
    const api = market({
      'POST /auth/register': {
        status: 201,
        session: '41.0',
        body: { user: unverified, verification_email_queued: true },
      },
      'GET /user': { body: { user: unverified } },
    });
    const { user } = renderApp('/market/register');
    await user.type(await screen.findByLabelText('Nom complet'), 'Yacine Haddad');
    expect(screen.queryByLabelText('Nom de l’entreprise')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Adresse e-mail'), 'yacine@example.test');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026');
    await user.type(screen.getByLabelText('Confirmez le mot de passe'), 'Secret-2026');
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));

    expect(
      await screen.findByRole('heading', { name: 'Confirmez votre adresse e-mail' })
    ).toBeVisible();
    expect(currentPath()).toBe('/market/verify-email');
    expect(api.to('POST /auth/register')[0]?.body).toMatchObject({ account: 'customer' });
    expect(api.to('POST /auth/register')[0]?.body).not.toHaveProperty('workspace_name');
    expect(api.to('GET /market/account/orders')).toHaveLength(0);
  });

  it('mène à ses achats depuis la connexion des commerçants, jamais à un espace', async () => {
    market({ 'POST /auth/login': { session: '41.0', body: { user: buyer } } });
    const { user } = renderApp('/login');
    await user.type(await screen.findByLabelText('Adresse e-mail'), 'yacine@example.test');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: 'Mon compte' })).toBeVisible();
    expect(currentPath()).toBe('/market/account');
  });

  it('renvoie d’une page de l’application des commerçants vers le compte', async () => {
    market();
    openSession();
    renderApp('/sales');
    expect(await screen.findByRole('heading', { name: 'Mon compte' })).toBeVisible();
  });

  it('demande la connexion, puis revient à la page voulue', async () => {
    market({ 'POST /auth/login': { session: '41.0', body: { user: buyer } } });
    const { user } = renderApp('/market/account?tab=addresses');
    await user.type(await screen.findByLabelText('Adresse e-mail'), 'yacine@example.test');
    expect(currentPath()).toBe('/market/login');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: 'Maison' })).toBeVisible();
  });

  it('marché fermé : les comptes s’ouvrent encore, sans nouvelle inscription', async () => {
    market({ 'GET /market': { body: { data: marketInfo({ is_open: false }) } } });
    openSession();
    renderApp('/market/account');
    expect(await screen.findByText('Belkacem Import')).toBeVisible();
  });
});

describe('compte d’un acheteur', () => {
  it('liste ses commandes, qui s’ouvrent avec leur clé', async () => {
    const api = market({
      [`GET /market/orders/${NUMBER}`]: { body: { data: trackedOrder({ is_saved: true }) } },
    });
    openSession();
    const { user } = renderApp('/market/account');
    const link = await screen.findByRole('link', { name: 'Belkacem Import' });
    const row = within(screen.getByRole('list', { name: 'Mes commandes' }));
    expect(row.getByText('Montre classique, Coque, Sac + 2')).toBeVisible();
    expect(row.getByText('Expédiée')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Terminées' }));
    await waitFor(() =>
      expect(api.to('GET /market/account/orders').at(-1)?.params).toMatchObject({ group: 'done' })
    );
    await user.click(link);
    expect(await screen.findByRole('heading', { name: `Commande ${NUMBER}` })).toBeVisible();
    expect(api.to(`GET /market/orders/${NUMBER}`)[0]?.orderKey).toBe('cle-secrete');
    // Déjà dans le compte : un lien pour y revenir, et rien à y ajouter
    expect(screen.getByRole('link', { name: 'Mes commandes' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ajouter à mon compte' })).not.toBeInTheDocument();
  });

  it('ajoute au compte une commande passée sans lui', async () => {
    const api = market({
      [`GET /market/orders/${NUMBER}`]: { body: { data: trackedOrder() } },
      [`PUT /market/account/orders/${NUMBER}`]: {
        body: { data: trackedOrder({ is_saved: true }) },
      },
    });
    openSession();
    const { user } = renderApp(`/market/orders/${NUMBER}#cle-secrete`);
    await user.click(await screen.findByRole('button', { name: 'Ajouter à mon compte' }));
    expect(await screen.findByRole('link', { name: 'Mes commandes' })).toBeVisible();
    expect(api.to(`PUT /market/account/orders/${NUMBER}`)[0]?.orderKey).toBe('cle-secrete');
  });

  it('enregistre, corrige et supprime une adresse', async () => {
    let saved: SavedAddress[] = [];
    const api = market({
      'GET /market/account/addresses': () => ({ body: { data: saved } }),
      'POST /market/account/addresses': ({ body }) => {
        if (body.address === 'x') return apiError(409, 'TOO_MANY_ADDRESSES');
        saved = [address({ address: String(body.address) })];
        return { status: 201, body: { data: saved } };
      },
      'PUT /market/account/addresses/adr-1': ({ body }) => {
        saved = [address({ address: String(body.address) })];
        return { body: { data: saved } };
      },
      'DELETE /market/account/addresses/adr-1': () => {
        saved = [];
        return { status: 204 };
      },
    });
    openSession();
    const { user } = renderApp('/market/account?tab=addresses');
    expect(await screen.findByText('Aucune adresse enregistrée')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Ajouter une adresse' }));
    const dialog = within(await screen.findByRole('dialog'));
    // Le nom vient du profil ; la première est d'office l'adresse habituelle
    expect(dialog.getByLabelText('Nom et prénom')).toHaveValue('Yacine Haddad');
    expect(dialog.queryByLabelText('En faire mon adresse habituelle')).not.toBeInTheDocument();
    await user.type(dialog.getByLabelText('Téléphone'), '0661');
    await user.type(dialog.getByLabelText('Adresse'), 'x');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await dialog.findByText(/Écrivez un numéro complet/)).toBeVisible();
    expect(api.to('POST /market/account/addresses')).toHaveLength(0);

    await user.type(dialog.getByLabelText('Téléphone'), ' 22 33 44');
    await choose(user, dialog.getByRole('combobox', { name: 'Wilaya' }), '16');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await dialog.findByText(/Supprimez une adresse/)).toBeVisible();
    await user.clear(dialog.getByLabelText('Adresse'));
    await user.type(dialog.getByLabelText('Adresse'), '3, rue de la Casbah');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('heading', { name: 'Maison' })).toBeVisible();
    expect(api.to('POST /market/account/addresses').at(-1)?.body).toEqual({
      label: null,
      contact_name: 'Yacine Haddad',
      contact_phone: '0661 22 33 44',
      wilaya: 16,
      commune: null,
      address: '3, rue de la Casbah',
      is_default: true,
    });

    await user.click(screen.getByRole('button', { name: 'Modifier : Maison' }));
    const edit = within(await screen.findByRole('dialog'));
    await user.clear(edit.getByLabelText('Adresse'));
    await user.type(edit.getByLabelText('Adresse'), '9, rue Larbi Ben M’hidi');
    await user.click(edit.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('9, rue Larbi Ben M’hidi')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Supprimer Maison' }));
    const confirm = within(await screen.findByRole('alertdialog'));
    await user.click(confirm.getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByText('Aucune adresse enregistrée')).toBeVisible();
  });
});

describe('commander avec un compte', () => {
  const placed = {
    number: NUMBER,
    key: 'cle-secrete',
    store: 'Belkacem Import',
    total: '2900.000000',
    fulfilment: 'delivery',
  };
  const fill = () => useCartStore.setState({ lines: [keptLine()], fulfilments: {} });

  it('remplit la commande avec l’adresse habituelle, ou une autre du compte', async () => {
    fill();
    const api = market({
      'POST /market/orders': { status: 201, body: { data: [placed] } },
    });
    openSession();
    const { user } = renderApp('/market/checkout');
    expect(await screen.findByLabelText('Adresse')).toHaveValue('3, rue de la Casbah');
    expect(screen.getByLabelText('Nom et prénom')).toHaveValue('Yacine Haddad');
    expect(screen.getByRole('combobox', { name: 'Wilaya' })).toHaveTextContent('Alger');
    expect(screen.queryByText('Vous avez déjà un compte ?')).not.toBeInTheDocument();

    await choose(user, screen.getByRole('combobox', { name: 'Adresse enregistrée' }), 'adr-2');
    expect(screen.getByLabelText('Adresse')).toHaveValue('8, boulevard Front de Mer');
    expect(screen.getByLabelText('Téléphone')).toHaveValue('0550 00 11 22');
    await waitFor(() =>
      expect(api.to('POST /market/cart').at(-1)?.body).toMatchObject({ wilaya: '31' })
    );
    expect(
      screen.queryByLabelText('Enregistrer cette adresse dans mon compte')
    ).not.toBeInTheDocument();
  });

  it('garde une nouvelle adresse seulement si on le demande', async () => {
    fill();
    const api = market({
      'GET /market/account/addresses': { body: { data: [address()] } },
      'POST /market/account/addresses': { status: 201, body: { data: [address(), office] } },
      'POST /market/orders': { status: 201, body: { data: [placed] } },
    });
    openSession();
    const { user } = renderApp('/market/checkout');
    const street = await screen.findByLabelText('Adresse');
    await user.clear(street);
    await user.type(street, '12, cité des Pins');
    expect(screen.getByRole('combobox', { name: 'Adresse enregistrée' })).toHaveTextContent(
      'Une autre adresse'
    );
    await user.click(screen.getByLabelText('Enregistrer cette adresse dans mon compte'));
    await user.click(screen.getByRole('button', { name: 'Confirmer la commande' }));
    expect(
      await screen.findByRole('heading', { name: 'Votre commande est envoyée' })
    ).toBeVisible();
    await waitFor(() =>
      expect(api.to('POST /market/account/addresses')[0]?.body).toMatchObject({
        address: '12, cité des Pins',
        wilaya: 16,
        is_default: false,
      })
    );
    expect(screen.getByRole('link', { name: 'Mes commandes' })).toBeVisible();
    // Passée avec le compte : elle y est déjà
    expect(api.to(`PUT /market/account/orders/${NUMBER}`)).toHaveLength(0);
  });

  it('un visiteur peut se connecter sans perdre son panier, ou garder sa commande après coup', async () => {
    fill();
    useWilaya.setState({ wilaya: '16' });
    const api = market({
      'POST /market/orders': { status: 201, body: { data: [placed] } },
      'POST /auth/login': { session: '41.0', body: { user: buyer } },
      [`PUT /market/account/orders/${NUMBER}`]: {
        body: { data: trackedOrder({ is_saved: true }) },
      },
    });
    const { user } = renderApp('/market/checkout');
    await user.type(await screen.findByLabelText('Nom et prénom'), 'Yacine Haddad');
    await user.type(screen.getByLabelText('Téléphone'), '0661 22 33 44');
    await user.type(screen.getByLabelText('Adresse'), '3, rue de la Casbah');
    expect(screen.getByText('Vous avez déjà un compte ?')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Confirmer la commande' }));
    await screen.findByRole('heading', { name: 'Votre commande est envoyée' });

    await user.click(screen.getByRole('link', { name: 'Créer un compte' }));
    // Elle en avait déjà un : la commande la suit aussi par la connexion
    const main = within(await screen.findByRole('main'));
    await user.click(await main.findByRole('link', { name: 'Se connecter' }));
    await user.type(await screen.findByLabelText('Adresse e-mail'), 'yacine@example.test');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));

    expect(
      await screen.findByRole('heading', { name: 'Votre commande est envoyée' })
    ).toBeVisible();
    expect(await screen.findByRole('link', { name: 'Mes commandes' })).toBeVisible();
    expect(api.to(`PUT /market/account/orders/${NUMBER}`)[0]?.orderKey).toBe('cle-secrete');
  });
});
