import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PublicInvitation } from '../../shared/types';
import { apiError, connectedRoutes, fakeApi, makeUser, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';

const invitation = (overrides: Partial<PublicInvitation> = {}) => ({
  body: {
    data: {
      email: 'amina@example.test',
      workspace: 'Import Sahel',
      role: 'accountant',
      invited_by: 'Karim Saadi',
      expires_at: '2027-01-03T09:00:00Z',
      has_account: false,
      ...overrides,
    },
  },
});
const joined = makeWorkspace({ id: 'ws-2', name: 'Import Sahel', role: 'accountant' });
const dashboard = connectedRoutes()['GET /workspaces/ws-1/dashboard'] ?? {};

beforeEach(resetBrowser);

describe('invitation', () => {
  it('crée le compte de la personne invitée et ouvre l’espace qui l’invite', async () => {
    const api = fakeApi({
      'GET /invitations/lien': invitation(),
      'POST /auth/register': {
        status: 201,
        body: { user: makeUser(), verification_email_queued: true },
        session: '42.0',
      },
      'GET /user': { body: { user: makeUser() } },
      'GET /workspaces': { body: { workspaces: [joined] } },
      'GET /workspaces/ws-2/dashboard': dashboard,
    });
    const { user } = renderApp('/invite/lien');

    expect(await screen.findByRole('heading', { name: 'Rejoindre Import Sahel' })).toBeVisible();
    expect(screen.getByText('Karim Saadi vous invite avec le rôle : Comptable.')).toBeVisible();
    expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('amina@example.test');
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAttribute('readonly');
    expect(screen.queryByLabelText('Nom de l’entreprise')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Nom complet'), 'Amina Belkacem');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026!');
    await user.type(screen.getByLabelText('Confirmez le mot de passe'), 'Secret-2026!');
    await user.click(screen.getByRole('button', { name: 'Créer mon compte et rejoindre' }));

    expect(
      await screen.findByRole('heading', { name: 'Bonjour Amina Belkacem' })
    ).toBeInTheDocument();
    expect(currentPath()).toBe('/dashboard');
    expect(api.to('POST /auth/register')[0]?.body).toMatchObject({
      email: 'amina@example.test',
      invitation_token: 'lien',
    });
  });

  it('passe par la connexion quand la personne a déjà un compte, puis revient', async () => {
    let member = false;
    const api = fakeApi({
      ...connectedRoutes(),
      'GET /workspaces': () => ({
        body: { workspaces: member ? [makeWorkspace(), joined] : [makeWorkspace()] },
      }),
      'GET /workspaces/ws-2/dashboard': dashboard,
      'GET /invitations/lien': invitation({ has_account: true }),
      'POST /auth/login': { body: { user: makeUser() }, session: '42.0' },
      'POST /invitations/lien/accept': () => {
        member = true;
        return { body: { data: { workspace_id: 'ws-2' } } };
      },
    });
    const { user } = renderApp('/invite/lien');

    await user.click(await screen.findByRole('link', { name: 'Se connecter' }));
    await user.type(await screen.findByLabelText('Adresse e-mail'), 'amina@example.test');
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026!');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));

    await user.click(await screen.findByRole('button', { name: 'Rejoindre l’espace' }));
    expect(await screen.findByText('Bienvenue dans Import Sahel.')).toBeInTheDocument();
    await waitFor(() => expect(currentPath()).toBe('/dashboard'));
    // L'espace rejoint est ouvert, pas celui que la personne avait déjà
    expect(await screen.findByRole('banner')).toHaveTextContent('Import Sahel');
    expect(api.to('POST /invitations/lien/accept')).toHaveLength(1);
  });

  it('demande de se déconnecter quand un autre compte est ouvert', async () => {
    openSession();
    fakeApi({
      ...connectedRoutes(),
      'GET /invitations/lien': invitation({ email: 'nadia@example.test' }),
      'POST /auth/logout': {},
    });
    const { user } = renderApp('/invite/lien');

    expect(await screen.findByText(/un autre compte que nadia@example.test/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rejoindre l’espace' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(
      await screen.findByRole('button', { name: 'Créer mon compte et rejoindre' })
    ).toBeInTheDocument();
  });

  it('distingue un lien périmé d’une panne', async () => {
    fakeApi({ 'GET /invitations/lien': apiError(410, 'INVITATION_INVALID') });
    const { unmount } = renderApp('/invite/lien');
    expect(
      await screen.findByRole('heading', { name: 'Cette invitation n’est plus valable' })
    ).toBeInTheDocument();
    unmount();

    resetBrowser();
    fakeApi({ 'GET /invitations/lien': apiError(429, 'RATE_LIMITED', { retry_after: 20 }) });
    renderApp('/invite/lien');
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});
