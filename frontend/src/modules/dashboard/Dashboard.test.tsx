import { beforeEach, describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { queryClient } from '../../services/api';
import type { Dashboard } from '../../shared/types';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makeDashboard,
  makeUser,
  makeWorkspace,
  type FakeRequest,
} from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser, storedSession } from '../../test/renderApp';
import { choose } from '../../test/choose';

describe('tableau de bord', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('affiche des états vides, jamais de chiffres inventés', async () => {
    fakeApi(connectedRoutes());
    renderApp('/dashboard');

    expect(await screen.findByText('Aucune vente enregistrée')).toBeInTheDocument();
    expect(screen.getByText('Aucun achat enregistré')).toBeInTheDocument();
    expect(screen.getByText('Aucune dépense enregistrée')).toBeInTheDocument();
    expect(screen.getByText('Aucun client ne vous doit d’argent')).toBeInTheDocument();
    // La marge révèle les coûts : ce membre ne les voit pas
    expect(screen.queryByText('Marge')).not.toBeInTheDocument();
    expect(screen.getByText('Essai de l’offre Starter : 14 jours restants.')).toBeInTheDocument();
    expect(screen.getByText('Espace « Atelier Belkacem » créé')).toBeInTheDocument();
    const header = within(screen.getByRole('banner'));
    expect(header.getByText('Atelier Belkacem')).toBeInTheDocument();
    expect(header.getByText('Amina Belkacem')).toBeInTheDocument();
  });

  it('affiche les totaux renvoyés par l’API', async () => {
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces/ws-1/dashboard': {
        body: makeDashboard({
          overview: {
            revenue: { count: 2, total: '45000.000000' },
            receivable: { count: 0, total: '0.000000' },
            purchases: { count: 0, total: '0.000000' },
            expenses: { count: 0, total: '0.000000' },
            margin: null,
          },
        }),
      },
    });
    renderApp('/dashboard');
    expect(await screen.findByText('2 opérations')).toBeInTheDocument();
    expect(screen.getByText(/45.?000 DA/)).toBeInTheDocument();
  });

  it('montre la marge à qui voit les coûts, et ce qu’il reste à encaisser', async () => {
    let margin: Dashboard['overview']['margin'] = null;
    const revenue = { count: 2, total: '45000.000000' };
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces': {
        body: { workspaces: [makeWorkspace({ permissions: ['manage_landed_costs'] })] },
      },
      'GET /workspaces/ws-1/dashboard': () => ({
        body: makeDashboard({
          overview: {
            ...makeDashboard().overview,
            revenue,
            receivable: { count: 1, total: '30000.000000' },
            margin,
          },
        }),
      }),
    });
    const { unmount } = renderApp('/dashboard');
    expect(
      await screen.findByText('Calculée à partir des achats et des ventes')
    ).toBeInTheDocument();
    expect(screen.getByText('Reste à encaisser').parentElement).toHaveTextContent(
      /30.?000 DA1 opération/
    );
    unmount();
    queryClient.clear();

    margin = {
      gross_profit: '10212.500000',
      margin_percentage: '22.69',
      markup_percentage: '29.35',
    };
    renderApp('/dashboard');
    expect(await screen.findByText('22,7 % du prix de vente')).toBeInTheDocument();
    expect(screen.getByText('Marge').parentElement).toHaveTextContent('10 212 DA');
  });

  it('affiche la valeur du stock et ce qu’il faut racheter, selon les droits', async () => {
    let stock: Dashboard['stock'] = { low: 2, value: '17312.500000' };
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces/ws-1/dashboard': () => ({ body: makeDashboard({ stock }) }),
    });
    const { unmount } = renderApp('/dashboard');
    expect(await screen.findByText('2 produits sont à racheter.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir la liste' })).toHaveAttribute(
      'href',
      '/inventory?state=low'
    );
    expect(screen.getByText('Valeur du stock').parentElement).toHaveTextContent('17 312 DA');
    unmount();

    // Sans accès aux coûts : l'alerte reste, la valeur disparaît
    stock = { low: 1, value: null };
    queryClient.clear();
    renderApp('/dashboard');
    expect(await screen.findByText('1 produit est à racheter.')).toBeInTheDocument();
    expect(screen.queryByText('Valeur du stock')).not.toBeInTheDocument();
  });

  it('explique la fin de l’essai', async () => {
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces/ws-1/dashboard': apiError(403, 'TRIAL_EXPIRED'),
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'L’essai de cet espace est terminé : il est en lecture seule.'
    );
    expect(screen.queryByText('Aucune vente enregistrée')).not.toBeInTheDocument();
  });

  it('mène de l’essai aux offres, pour qui peut les voir', async () => {
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces': {
        body: { workspaces: [makeWorkspace({ permissions: ['view_subscription'] })] },
      },
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('link', { name: 'Voir les offres' })).toHaveAttribute(
      'href',
      '/subscriptions'
    );
    expect(screen.getByRole('link', { name: 'Abonnement' })).toBeInTheDocument();
  });

  it('ouvre la navigation dans un tiroir sur petit écran', async () => {
    fakeApi(connectedRoutes());
    const { user } = renderApp('/dashboard');
    await user.click(await screen.findByRole('button', { name: 'Ouvrir le menu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Navigation principale' });
    await user.click(within(drawer).getByRole('link', { name: 'Mon profil' }));
    expect(await screen.findByRole('heading', { name: 'Mon profil' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('demande de choisir entre plusieurs espaces', async () => {
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces': {
        body: {
          workspaces: [makeWorkspace(), makeWorkspace({ id: 'ws-2', name: 'Second espace' })],
        },
      },
      'GET /workspaces/ws-2/dashboard': { body: makeDashboard() },
    });
    const { user } = renderApp('/dashboard');
    await user.click(await screen.findByRole('button', { name: /Second espace/ }));
    expect(await screen.findByText('Vue d’ensemble de l’espace Second espace')).toBeInTheDocument();
  });
});

describe('déconnexion', () => {
  beforeEach(() => {
    resetBrowser();
    openSession(true);
  });

  async function logoutFromMenu(reply: Parameters<typeof fakeApi>[0][string]) {
    const api = fakeApi({ ...connectedRoutes(), 'POST /auth/logout': reply });
    const { user } = renderApp('/dashboard');
    await user.click(await screen.findByRole('button', { name: /Menu du compte/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }));
    return api;
  }

  it('ferme la session côté serveur, puis dans le navigateur', async () => {
    const api = await logoutFromMenu({});
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    expect(await screen.findByText('Vous êtes déconnecté.')).toBeInTheDocument();
    expect(api.to('POST /auth/logout').map(({ session }) => session)).toEqual(['41']);
    expect(storedSession()).toBeNull();
  });

  it('dit la vérité si le serveur n’a pas confirmé', async () => {
    await logoutFromMenu('network-error');
    expect(await screen.findByText(/le serveur n’a pas répondu/)).toBeInTheDocument();
    expect(storedSession()).toBeNull();

    // Le serveur l'apprend dès qu'il répond : le cookie de session ne doit pas rester utilisable
    const api = fakeApi({ 'POST /auth/logout': {}, 'GET /platform': { body: { data: {} } } });
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(api.to('POST /auth/logout')[0]?.session).toBe('41'));
    act(() => void window.dispatchEvent(new Event('online')));
    expect(api.to('POST /auth/logout')).toHaveLength(1);
  });
});

describe('profil', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('enregistre les informations et change la langue', async () => {
    const api = fakeApi({
      ...connectedRoutes(),
      'PUT /user': ({ body }: FakeRequest) => ({ body: { user: makeUser(body) } }),
    });
    const { user } = renderApp('/profile');
    const name = await screen.findByLabelText('Nom complet');
    await user.clear(name);
    await user.type(name, 'Amina B.');
    await choose(user, screen.getByLabelText('Langue de l’interface et des e-mails'), 'en');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect(api.to('PUT /user')[0]?.body).toEqual({ name: 'Amina B.', phone: null, locale: 'en' });
    expect(within(screen.getByRole('banner')).getByText('Amina B.')).toBeInTheDocument();
  });

  it('signale un mot de passe actuel incorrect', async () => {
    fakeApi({ ...connectedRoutes(), 'PUT /user/password': apiError(400, 'INVALID_PASSWORD') });
    const { user } = renderApp('/profile');
    await user.type(await screen.findByLabelText('Mot de passe actuel'), 'faux');
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau-2026');
    await user.type(screen.getByLabelText('Confirmez le mot de passe'), 'Nouveau-2026');
    await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
    expect(await screen.findByText('Le mot de passe actuel est incorrect.')).toBeInTheDocument();
  });
});
