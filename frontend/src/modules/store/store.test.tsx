import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { paginated } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { listedProduct, listing, marketInfo, store, storeState } from '../../test/storeData';

const WS = '/workspaces/ws-1';
const OWNER = ['manage_store', 'manage_listings', 'view_products'];

const routes = (permissions = OWNER, state = storeState()): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  'GET /market': { body: { data: marketInfo() } },
  [`GET ${WS}/store`]: { body: { data: state } },
  [`GET ${WS}/store/listings`]: {
    body: {
      ...paginated([listing()]),
      meta: { ...paginated([1]).meta, statuses: { published: 1 } },
    },
  },
  [`GET ${WS}/store/listings/lst-1`]: { body: { data: listing(), product: listedProduct() } },
  [`GET ${WS}/products/prd-1/images`]: { body: { data: [] } },
});

describe('boutique en ligne', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('propose une adresse à partir du nom, jusqu’à ce qu’on l’écrive soi-même', async () => {
    const api = fakeApi({
      ...routes(
        OWNER,
        storeState({ store: null, suggestion: { name: 'Import Atlas', phone: '0550 12 34 56' } })
      ),
      [`PUT ${WS}/store`]: { body: { data: storeState({ store: store({ status: 'draft' }) }) } },
    });
    const { user } = renderApp('/store');
    await user.click(await screen.findByRole('button', { name: 'Créer ma boutique' }));

    const name = await screen.findByLabelText('Nom de la boutique');
    const address = screen.getByLabelText('Adresse web');
    expect(address).toHaveValue('import-atlas');
    await user.clear(name);
    await user.type(name, 'L’Élégance & Co');
    expect(address).toHaveValue('l-elegance-co');
    await user.clear(address);
    await user.type(address, 'elegance');
    await user.type(name, ' Alger');
    expect(address).toHaveValue('elegance');

    await user.click(screen.getByRole('button', { name: 'Créer la boutique' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/store`)[0]?.body).toMatchObject({
        name: 'L’Élégance & Co Alger',
        slug: 'elegance',
        phone: '0550 12 34 56',
        email: null,
        wilaya: null,
      })
    );
  });

  it('ne laisse pas demander l’ouverture d’une boutique incomplète', async () => {
    fakeApi(
      routes(
        OWNER,
        storeState({
          store: store({ status: 'draft', is_open: false, opened_at: null, missing: ['rates'] }),
        })
      )
    );
    renderApp('/store');
    expect(await screen.findByRole('button', { name: 'Demander l’ouverture' })).toBeDisabled();
    expect(screen.getByText('au moins une wilaya livrée, avec son tarif')).toBeInTheDocument();
  });

  it('dit quand la boutique est prête mais que Caba Market est encore fermé', async () => {
    fakeApi(routes(OWNER, storeState({ market_open: false })));
    renderApp('/store');
    expect(await screen.findByText(/pas encore ouvert au public/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Voir la boutique' })).not.toBeInTheDocument();
  });

  it('ne montre ni réglages ni annonces à qui n’en a pas le droit', async () => {
    fakeApi(routes(['view_market_orders']));
    renderApp('/store');
    await screen.findByRole('heading', { name: 'Atelier Belkacem' });
    for (const tab of ['Annonces', 'Réglages', 'Tarifs de livraison'])
      expect(screen.queryByRole('tab', { name: tab })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fermer la boutique' })).not.toBeInTheDocument();
  });

  it('renvoie vers les offres quand la vente en ligne n’est pas comprise', async () => {
    fakeApi(routes([...OWNER, 'view_subscription'], storeState({ is_included: false })));
    renderApp('/store');
    expect(await screen.findByRole('link', { name: 'Voir les offres' })).toHaveAttribute(
      'href',
      '/subscriptions'
    );
  });
});

describe('annonce', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('n’envoie la quantité que si on l’a changée : des ventes ont pu la réduire', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/store/listings/lst-1`]: { body: { data: listing(), product: listedProduct() } },
    });
    const { user } = renderApp('/store/listings/lst-1');
    const price = await screen.findByLabelText('Prix (DA)');
    await user.clear(price);
    await user.type(price, '2600,50');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/store/listings/lst-1`)).toHaveLength(1));
    const first = api.to(`PUT ${WS}/store/listings/lst-1`)[0]?.body as Record<string, unknown>;
    expect(first.price).toBe('2600.50');
    expect(first).not.toHaveProperty('quantity_left');
    expect(first).not.toHaveProperty('product_id');

    const limit = screen.getByLabelText('Quantité maximale en ligne');
    await user.clear(limit);
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/store/listings/lst-1`)).toHaveLength(2));
    expect(api.to(`PUT ${WS}/store/listings/lst-1`)[1]?.body).toMatchObject({
      quantity_left: null,
    });
  });

  it('refuse une promotion plus chère que le prix, sans appeler l’API', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/store/listings/lst-1');
    await user.type(await screen.findByLabelText('Prix en promotion (DA)'), '2500');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/doit être plus bas que le prix normal/)).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/store/listings/lst-1`)).toHaveLength(0);
  });

  it('ne demande le coût de revient que pour les rôles qui le voient', async () => {
    const api = fakeApi(routes());
    renderApp('/store/listings/lst-1');
    await screen.findByLabelText('Prix (DA)');
    expect(screen.queryByText(/Coût de revient/)).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/products/prd-1/prices`)).toHaveLength(0);
  });

  it('se lit sans se modifier quand l’administration l’a retirée', async () => {
    const removed = listing({ status: 'removed', status_reason: 'Contrefaçon', is_live: false });
    fakeApi({
      ...routes(),
      [`GET ${WS}/store/listings/lst-1`]: { body: { data: removed, product: listedProduct() } },
    });
    renderApp('/store/listings/lst-1');
    expect(await screen.findByText(/a retiré cette annonce. Motif : Contrefaçon/)).toBeVisible();
    expect(screen.getByLabelText('Titre')).toBeDisabled();
    for (const name of ['Enregistrer', 'Mettre en ligne', 'Supprimer'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('garde la photo d’une annonce en ligne et explique pourquoi', async () => {
    const photo = { id: 'img-1', url: '/a.webp', thumbnail: '/a-s.webp', width: 10, height: 10 };
    fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1/images`]: { body: { data: [photo] } },
      [`DELETE ${WS}/products/prd-1/images/img-1`]: apiError(409, 'LAST_IMAGE'),
    });
    const { user } = renderApp('/store/listings/lst-1');
    await user.click(await screen.findByRole('button', { name: 'Supprimer Photo 1' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })
    );
    expect(await screen.findByText(/garde au moins une photo/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Photo 1' })).toBeInTheDocument();
  });
});
