import { screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUser, page, platformLog } from '../../../test/adminData';
import {
  adminCase,
  adminCategories,
  adminListing,
  adminMarketOverview,
  adminOrder,
  adminStore,
  claimCase,
  reportCase,
} from '../../../test/adminMarketData';
import { choose } from '../../../test/choose';
import { apiError, fakeApi, makePlatform, makeUser } from '../../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../../test/renderApp';
import { marketInfo } from '../../../test/storeData';

const settings = {
  ...makePlatform(),
  ai_enabled: false,
  transfer_holder: null,
  transfer_bank: null,
  transfer_account: null,
  transfer_note: null,
  market_open: false,
  market_review_stores: true,
  market_review_listings: false,
  market_order_hours: 72,
};

const adminApi = (routes: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /user': {
      body: { user: makeUser({ is_super_admin: true, two_factor_enabled: true }) },
    },
    'GET /workspaces': { body: { workspaces: [] } },
    'GET /platform': { body: { data: makePlatform() } },
    'GET /market': { body: { data: marketInfo() } },
    'GET /admin/settings': { body: { data: settings } },
    'GET /admin/market': { body: { data: adminMarketOverview() } },
    'GET /admin/market/categories': { body: { data: adminCategories() } },
    ...routes,
  });

beforeAll(() => import('../AdminRoutes'), 60_000);
beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('vue d’ensemble de Caba Market', () => {
  it('dit que la vitrine est fermée et mène à ce qui attend une décision', async () => {
    const api = adminApi({ 'GET /admin/market/stores': { body: page([adminStore()]) } });
    const { user } = renderApp('/admin/market');
    expect(await screen.findByText(/Caba Market est fermé au public/)).toBeVisible();
    expect(await screen.findByText('2 signalements à vérifier')).toBeVisible();
    // Rien à traiter : rien d'affiché
    expect(screen.queryByText(/réclamation ouverte/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Alger' })).toBeVisible();

    await user.click(screen.getByRole('link', { name: '1 boutique attend votre accord' }));
    expect(await screen.findByRole('link', { name: 'Sahara Textile' })).toBeVisible();
    expect(api.to('GET /admin/market/stores').at(-1)?.params).toMatchObject({ status: 'pending' });
  });
});

describe('boutiques et annonces', () => {
  it('accepte une boutique sans motif, la suspend avec un motif', async () => {
    const active = adminStore({ status: 'active', is_open: true });
    const api = adminApi({
      'GET /admin/market/stores/store-9': { body: { data: adminStore() } },
      'PUT /admin/market/stores/store-9/status': ({ body }) => ({
        body: {
          data:
            body.action === 'approve'
              ? active
              : adminStore({
                  status: 'suspended',
                  status_reason: String(body.reason),
                  logs: [platformLog({ event: 'store_suspended', label: 'Sahara Textile' })],
                }),
        },
      }),
    });
    const { user } = renderApp('/admin/market/stores/store-9');
    await user.click(await screen.findByRole('button', { name: 'Accepter' }));
    const question = within(screen.getByRole('alertdialog'));
    expect(question.getByText('Ouvrir la boutique Sahara Textile ?')).toBeVisible();
    await user.click(question.getByRole('button', { name: 'Accepter' }));

    await user.click(await screen.findByRole('button', { name: 'Suspendre' }));
    expect(screen.queryByRole('button', { name: 'Accepter' })).toBeNull();
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Suspendre' }));
    expect(await dialog.findByText('Ce champ est obligatoire.')).toBeVisible();
    await user.type(dialog.getByLabelText('Motif'), 'Contrefaçons répétées');
    await user.click(dialog.getByRole('button', { name: 'Suspendre' }));

    expect(await screen.findByText('Contrefaçons répétées')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Rétablir' })).toBeVisible();
    expect(screen.getByText('Boutique suspendue')).toBeVisible();
    expect(api.to('PUT /admin/market/stores/store-9/status').map(({ body }) => body)).toEqual([
      { action: 'approve' },
      { action: 'suspend', reason: 'Contrefaçons répétées' },
    ]);
  });

  it('explique pourquoi une boutique ouverte ne se voit pas, et ce qui lui manque', async () => {
    adminApi({
      'GET /admin/market/stores/store-9': {
        body: {
          data: adminStore({ status: 'active', is_blocked: true, missing: ['phone', 'rates'] }),
        },
      },
    });
    renderApp('/admin/market/stores/store-9');
    expect(await screen.findByText(/invisible des acheteurs/)).toBeVisible();
    expect(
      screen.getByText(
        'Il manque : un numéro de téléphone, au moins une wilaya livrée, avec son tarif.'
      )
    ).toBeVisible();
  });

  it('retrouve une annonce signalée et la retire', async () => {
    const api = adminApi({
      'GET /admin/market/listings': { body: page([adminListing()]) },
      'GET /admin/market/listings/lst-9': {
        body: { data: adminListing({ cases: [adminCase()] }) },
      },
      'PUT /admin/market/listings/lst-9/status': ({ body }) => ({
        body: {
          data: adminListing({
            status: 'removed',
            is_visible: false,
            status_reason: String(body.reason),
          }),
        },
      }),
    });
    const { user } = renderApp('/admin/market?tab=listings');
    await user.click(await screen.findByLabelText('Signalées'));
    await waitFor(() =>
      expect(api.to('GET /admin/market/listings').at(-1)?.params).toMatchObject({ reported: '1' })
    );
    expect(await screen.findAllByText('1 signalement')).not.toHaveLength(0);
    await user.click(screen.getByRole('link', { name: 'Coton imprimé' }));
    expect(await screen.findByRole('link', { name: 'Contrefaçon' })).toHaveAttribute(
      'href',
      '/admin/market/cases/case-1'
    );
    expect(screen.getByRole('link', { name: 'Voir la page publique' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Retirer' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Motif'), 'Marque imitée');
    await user.click(dialog.getByRole('button', { name: 'Retirer' }));
    expect(await screen.findByRole('button', { name: 'Rétablir' })).toBeVisible();
    // Retirée, elle n'a plus de page publique
    expect(screen.queryByRole('link', { name: 'Voir la page publique' })).toBeNull();
  });

  it('garde la fenêtre ouverte, avec l’explication, quand l’état a changé entre-temps', async () => {
    adminApi({
      'GET /admin/market/listings/lst-9': { body: { data: adminListing() } },
      'PUT /admin/market/listings/lst-9/status': apiError(409, 'INVALID_TRANSITION'),
    });
    const { user } = renderApp('/admin/market/listings/lst-9');
    await user.click(await screen.findByRole('button', { name: 'Retirer' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Motif'), 'Interdit');
    await user.click(dialog.getByRole('button', { name: 'Retirer' }));
    expect(await dialog.findByRole('alert')).toBeVisible();
  });
});

describe('commandes, réclamations et signalements', () => {
  it('liste les commandes d’une boutique sans nommer les acheteurs', async () => {
    const api = adminApi({
      'GET /admin/market/orders': { body: page([adminOrder({ open_claim_id: 'case-2' })]) },
      'GET /admin/market/stores/store-9': { body: { data: adminStore() } },
    });
    const { user } = renderApp('/admin/market?tab=orders&store=store-9');
    expect(await screen.findByText('CM-7K2M-94QX')).toBeVisible();
    expect(screen.getByText(/restent entre eux et la boutique/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Réclamation' })).toHaveAttribute(
      'href',
      '/admin/market/cases/case-2'
    );
    expect(api.to('GET /admin/market/orders').at(-1)?.params).toMatchObject({
      store_id: 'store-9',
    });

    await user.click(
      await screen.findByRole('button', {
        name: 'Retirer le filtre Boutique : Sahara Textile',
      })
    );
    await waitFor(() =>
      expect(api.to('GET /admin/market/orders').at(-1)?.params.store_id).toBeUndefined()
    );
  });

  it('répond dans une réclamation puis la clôt avec une explication', async () => {
    const api = adminApi({
      'GET /admin/market/cases/case-2': { body: { data: claimCase() } },
      'POST /admin/market/cases/case-2/messages': ({ body }) => ({
        body: {
          data: claimCase({
            messages: [
              ...claimCase().messages,
              { author: 'platform', body: String(body.message), at: '2026-12-28T09:00:00Z' },
            ],
          }),
        },
      }),
      'PUT /admin/market/cases/case-2/status': ({ body }) => ({
        body: {
          data: claimCase({
            status: 'resolved',
            closed_by: 'platform',
            decision: String(body.reason),
          }),
        },
      }),
    });
    const { user } = renderApp('/admin/market/cases/case-2');
    expect(await screen.findByText('Yacine Haddad')).toBeVisible();
    expect(screen.getByText(/servent à régler cette réclamation/)).toBeVisible();

    await user.type(screen.getByLabelText('Votre réponse'), 'La boutique doit la changer.');
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));
    expect(await screen.findByText('La boutique doit la changer.')).toBeVisible();
    expect(screen.getByText('Vous')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Marquer réglé' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/L’acheteur et la boutique lisent cette explication/)).toBeVisible();
    await user.type(dialog.getByLabelText('Motif'), 'Montre échangée');
    await user.click(dialog.getByRole('button', { name: 'Marquer réglé' }));
    expect(await screen.findByText('Montre échangée')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Marquer réglé' })).toBeNull();
    expect(api.to('PUT /admin/market/cases/case-2/status')[0]?.body).toEqual({
      status: 'resolved',
      reason: 'Montre échangée',
    });
  });

  it('ne permet pas de répondre à un signalement : la boutique n’en sait rien', async () => {
    adminApi({ 'GET /admin/market/cases/case-1': { body: { data: reportCase() } } });
    const { user } = renderApp('/admin/market/cases/case-1');
    expect(await screen.findByText('Faux logo.')).toBeVisible();
    expect(screen.queryByLabelText('Votre réponse')).toBeNull();
    expect(screen.getByRole('link', { name: 'Coton imprimé' })).toHaveAttribute(
      'href',
      '/admin/market/listings/lst-9'
    );
    await user.click(screen.getByRole('button', { name: 'Classer sans suite' }));
    expect(screen.getByText(/Cette note reste interne/)).toBeVisible();
  });
});

describe('catégories et réglages', () => {
  it('range, crée et supprime ; une catégorie utilisée ne se supprime pas', async () => {
    const [watches, books] = adminCategories();
    const reply = (list: unknown[]) => ({ body: { data: list } });
    const api = adminApi({
      'PUT /admin/market/categories/order': reply([books, watches]),
      'POST /admin/market/categories': reply([
        books,
        watches,
        { ...books, id: 'cat-3', name: { fr: 'Tapis', ar: 'زرابي', en: 'Rugs' } },
      ]),
      'DELETE /admin/market/categories/cat-2': reply([watches]),
    });
    const { user } = renderApp('/admin/market?tab=categories');
    await user.click(await screen.findByRole('button', { name: 'Monter Livres' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/market/categories/order')[0]?.body).toEqual({
        ids: ['cat-2', 'cat-1'],
      })
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Monter Livres' })).toBeDisabled()
    );
    expect(screen.queryByRole('button', { name: 'Supprimer Montres' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Nouvelle catégorie' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Nom en français'), 'Tapis');
    await user.type(dialog.getByLabelText('Nom en anglais'), 'Rugs');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await dialog.findByText('Ce champ est obligatoire.')).toBeVisible();
    await user.type(dialog.getByLabelText('Nom en arabe'), 'زرابي');
    await user.click(dialog.getByRole('radio', { name: 'Dessin 8' }));
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Tapis')).toBeVisible();
    expect(api.to('POST /admin/market/categories')[0]?.body).toEqual({
      name: { fr: 'Tapis', ar: 'زرابي', en: 'Rugs' },
      icon: 'sofa',
      is_active: true,
    });

    await user.click(screen.getByRole('button', { name: 'Supprimer Livres' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })
    );
    await waitFor(() => expect(screen.queryByText('Livres')).toBeNull());
  });

  it('ouvre la place de marché sans toucher aux autres réglages', async () => {
    const api = adminApi({
      'PUT /admin/settings': ({ body }) => ({ body: { data: { ...settings, ...body } } }),
    });
    const { user } = renderApp('/admin/market?tab=settings');
    await user.click(await screen.findByLabelText('Ouvrir Caba Market au public'));
    const hours = screen.getByLabelText('Heures laissées à la boutique pour répondre');
    await user.clear(hours);
    await user.type(hours, '900');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Un nombre entier de 1 à 720.')).toBeVisible();
    await user.clear(hours);
    await user.type(hours, '48');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/settings')[0]?.body).toEqual({
        market_open: true,
        market_review_stores: true,
        market_review_listings: false,
        market_order_hours: 48,
      })
    );
    await waitFor(() => expect(screen.queryByText(/est fermé au public/)).toBeNull());
  });

  it('distingue les comptes d’acheteurs', async () => {
    const api = adminApi({
      'GET /admin/users': { body: page([adminUser({ account: 'customer', workspaces_count: 0 })]) },
    });
    const { user } = renderApp('/admin/users');
    expect(await screen.findAllByText('Acheteur')).not.toHaveLength(0);
    await choose(user, screen.getByLabelText('Compte'), 'customer');
    await waitFor(() =>
      expect(api.to('GET /admin/users').at(-1)?.params).toMatchObject({ account: 'customer' })
    );
  });
});
