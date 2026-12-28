import { beforeEach, describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { apiError, connectedRoutes, fakeApi, makeUser, type Reply } from '../../test/fakeApi';
import {
  currentPath,
  openSession,
  renderApp,
  resetBrowser,
  storedSession,
} from '../../test/renderApp';

const unverified = makeUser({ email_verified_at: null });

async function fillRegistration(
  user: UserEvent,
  overrides: { password?: string; confirmation?: string } = {}
) {
  const password = overrides.password ?? 'Secret-2026';
  await user.type(await screen.findByLabelText('Nom complet'), 'Amina Belkacem');
  await user.type(screen.getByLabelText('Nom de l’entreprise'), 'Atelier Belkacem');
  await user.type(screen.getByLabelText('Adresse e-mail'), 'amina@example.test');
  await user.type(screen.getByLabelText('Mot de passe'), password);
  await user.type(
    screen.getByLabelText('Confirmez le mot de passe'),
    overrides.confirmation ?? password
  );
  await user.click(screen.getByRole('button', { name: /Créer mon compte/ }));
}

async function fillLogin(user: UserEvent, password = 'Secret-2026') {
  await user.type(await screen.findByLabelText('Adresse e-mail'), 'amina@example.test');
  await user.type(screen.getByLabelText('Mot de passe'), password);
  await user.click(screen.getByRole('button', { name: /Se connecter/ }));
}

describe('inscription', () => {
  beforeEach(resetBrowser);

  it('valide les champs avant tout envoi', async () => {
    const api = fakeApi({});
    const { user } = renderApp('/register');

    await user.click(await screen.findByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByText('Saisissez au moins 2 caractères.')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAccessibleDescription(
      'Ce champ est obligatoire.'
    );
    expect(screen.getByLabelText('Mot de passe')).toBeInvalid();
    expect(api.accountRequests()).toHaveLength(0);
  });

  it('refuse deux mots de passe différents', async () => {
    const api = fakeApi({});
    const { user } = renderApp('/register');

    await fillRegistration(user, { confirmation: 'Autre-2026' });
    expect(await screen.findByText('Les deux mots de passe sont différents.')).toBeInTheDocument();
    expect(api.accountRequests()).toHaveLength(0);
  });

  it('crée le compte une seule fois puis demande la confirmation de l’adresse', async () => {
    let answer: (reply: Reply) => void = () => {};
    const api = fakeApi({
      'POST /auth/register': () => new Promise<Reply>((resolve) => (answer = resolve)),
      'GET /user': { body: { user: unverified } },
    });
    const { user } = renderApp('/register');

    await fillRegistration(user);
    const submit = screen.getByRole('button', { name: /Créer mon compte/ });
    await waitFor(() => expect(submit).toBeDisabled());
    await user.click(submit);
    expect(api.to('POST /auth/register')).toHaveLength(1);
    expect(api.to('POST /auth/register')[0]?.body).toMatchObject({
      name: 'Amina Belkacem',
      workspace_name: 'Atelier Belkacem',
      email: 'amina@example.test',
      password: 'Secret-2026',
      password_confirmation: 'Secret-2026',
      locale: 'fr',
    });

    answer({
      status: 201,
      body: { user: unverified, verification_email_queued: true },
      session: '42.0',
    });
    expect(
      await screen.findByRole('heading', { name: 'Confirmez votre adresse e-mail' })
    ).toBeInTheDocument();
    expect(screen.getByText(/amina@example\.test/)).toBeInTheDocument();
    expect(currentPath()).toBe('/verify-email');
  });

  it('place les erreurs de l’API sous le champ concerné', async () => {
    fakeApi({
      'POST /auth/register': {
        status: 422,
        body: {
          errors: { email: ['Cette adresse est déjà utilisée.'] },
          error: { code: 'VALIDATION_ERROR' },
        },
      },
    });
    const { user } = renderApp('/register');

    await fillRegistration(user);
    expect(await screen.findByText('Cette adresse est déjà utilisée.')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAccessibleDescription(
      'Cette adresse est déjà utilisée.'
    );
    expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
  });

  it('prévient si l’e-mail de confirmation n’est pas parti', async () => {
    fakeApi({
      'POST /auth/register': {
        status: 201,
        body: { user: unverified, verification_email_queued: false },
        session: '42.0',
      },
      'GET /user': { body: { user: unverified } },
    });
    const { user } = renderApp('/register');

    await fillRegistration(user);
    expect(await screen.findByText(/l’e-mail de confirmation n’est pas parti/)).toBeInTheDocument();
  });
});

describe('connexion', () => {
  beforeEach(resetBrowser);

  it('ouvre le tableau de bord et annonce sa session à l’API', async () => {
    const api = fakeApi({
      ...connectedRoutes(),
      'POST /auth/login': { body: { user: makeUser() }, session: '42.0' },
    });
    const { user } = renderApp('/login');

    await fillLogin(user);
    expect(
      await screen.findByRole('heading', { name: 'Bonjour Amina Belkacem' })
    ).toBeInTheDocument();
    expect(currentPath()).toBe('/dashboard');
    expect(api.to('POST /auth/login')[0]).toMatchObject({
      session: 'new',
      body: { remember: false },
    });
    expect(api.to('GET /workspaces')[0]?.session).toBe('42');
  });

  it('explique que le navigateur refuse les cookies', async () => {
    // La réponse arrive, mais le navigateur n'a rien gardé
    fakeApi({ 'POST /auth/login': { body: { user: makeUser() } } });
    const { user } = renderApp('/login');

    await fillLogin(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Votre navigateur refuse les cookies'
    );
    expect(currentPath()).toBe('/login');
  });

  it('suit la session des autres onglets', async () => {
    fakeApi(connectedRoutes());
    renderApp('/dashboard');
    await screen.findByRole('heading', { name: 'Connexion' });

    document.cookie = 'caba_session_id=43.0; Path=/';
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument();

    document.cookie = 'caba_session_id=; Path=/; Max-Age=0';
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
  });

  it('conserve la session sur l’appareil si l’utilisateur le demande', async () => {
    const api = fakeApi({
      ...connectedRoutes(),
      'POST /auth/login': { body: { user: makeUser() }, session: '42.1' },
    });
    const { user } = renderApp('/login');

    await user.click(await screen.findByLabelText('Se souvenir de moi sur cet appareil'));
    await fillLogin(user);
    await screen.findByRole('heading', { name: 'Bonjour Amina Belkacem' });
    expect(api.to('POST /auth/login')[0]?.body).toMatchObject({ remember: true });
    expect(storedSession()).toBe('42.1');
  });

  it('après une déconnexion, n’envoie pas la personne suivante sur la page de la précédente', async () => {
    fakeApi({
      ...connectedRoutes(),
      'POST /auth/logout': {},
      'POST /auth/login': { body: { user: makeUser() }, session: '42.0' },
    });
    openSession();
    const { user } = renderApp('/profile');
    await user.click(await screen.findByRole('button', { name: /Menu du compte/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }));
    await screen.findByRole('heading', { name: 'Connexion' });
    await fillLogin(user);
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument();
  });

  it('revient à la page demandée', async () => {
    fakeApi({
      ...connectedRoutes(),
      'POST /auth/login': { body: { user: makeUser() }, session: '42.0' },
    });
    const { user } = renderApp('/profile');

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    await fillLogin(user);
    expect(await screen.findByRole('heading', { name: 'Mon profil' })).toBeInTheDocument();
    expect(currentPath()).toBe('/profile');
  });

  it.each<[string, Reply, string]>([
    [
      'identifiants incorrects',
      apiError(401, 'INVALID_CREDENTIALS'),
      'Adresse e-mail ou mot de passe incorrect.',
    ],
    ['compte suspendu', apiError(403, 'ACCOUNT_DEACTIVATED'), 'Ce compte est suspendu.'],
    [
      'trop de tentatives',
      apiError(429, 'RATE_LIMITED', { retry_after: 42 }),
      'Réessayez dans 42 secondes.',
    ],
    ['panne du serveur', apiError(500, 'INTERNAL_ERROR'), 'Une erreur est survenue de notre côté.'],
    ['serveur injoignable', 'network-error', 'Le serveur ne répond pas.'],
  ])('explique un refus : %s', async (_, reply, message) => {
    fakeApi({ 'POST /auth/login': reply });
    const { user } = renderApp('/login');

    await fillLogin(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(currentPath()).toBe('/login');
    expect(storedSession()).toBeNull();
  });

  it.each<[string, Reply, string, string]>([
    [
      'trop de requêtes',
      apiError(429, 'RATE_LIMITED', { retry_after: 42 }),
      'Trop de requêtes en une minute',
      'Réessayez dans 42 secondes.',
    ],
    ['refus', apiError(403, 'ACCOUNT_DEACTIVATED'), 'Connexion au serveur impossible', 'suspendu'],
  ])('garde la session si le compte ne peut pas être relu : %s', async (_, reply, title, text) => {
    fakeApi({ 'GET /user': reply });
    openSession();
    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
    expect(storedSession()).toBe('41.0');
  });

  it('dirige un compte non vérifié vers la confirmation de son adresse', async () => {
    const api = fakeApi({
      'POST /auth/login': { body: { user: unverified }, session: '42.0' },
      'GET /user': { body: { user: unverified } },
      'POST /auth/resend-verification': {},
    });
    const { user } = renderApp('/login');

    await fillLogin(user);
    expect(
      await screen.findByRole('heading', { name: 'Confirmez votre adresse e-mail' })
    ).toBeInTheDocument();
    expect(api.to('GET /workspaces')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Renvoyer l’e-mail' }));
    expect(
      await screen.findByRole('button', { name: /Renvoyer l’e-mail \(\d+ s\)/ })
    ).toBeDisabled();
    expect(api.to('POST /auth/resend-verification')).toHaveLength(1);
  });
});

describe('lien de confirmation', () => {
  beforeEach(resetBrowser);
  const link = '/verify-email?id=user-1&expires=1&hash=abc&signature=def';

  it('transmet la signature à l’API et confirme le résultat', async () => {
    const api = fakeApi({ 'GET /auth/verify-email/user-1': {} });
    renderApp(link);

    expect(await screen.findByRole('heading', { name: 'Adresse confirmée' })).toBeInTheDocument();
    expect(api.accountRequests().map(({ url }) => url)).toEqual([
      '/auth/verify-email/user-1?expires=1&hash=abc&signature=def',
    ]);
  });

  it('explique un lien expiré', async () => {
    fakeApi({ 'GET /auth/verify-email/user-1': apiError(403, 'SIGNATURE_EXPIRED') });
    renderApp(link);
    expect(
      await screen.findByRole('heading', { name: 'Lien invalide ou expiré' })
    ).toBeInTheDocument();
  });
});

describe('mot de passe oublié', () => {
  beforeEach(resetBrowser);

  it('demande un lien puis change le mot de passe', async () => {
    const api = fakeApi({ 'POST /auth/forgot-password': {}, 'POST /auth/reset-password': {} });
    const { user, unmount } = renderApp('/forgot-password');
    await user.type(await screen.findByLabelText('Adresse e-mail'), 'amina@example.test');
    await user.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(
      await screen.findByText(/Si un compte existe pour amina@example\.test/)
    ).toBeInTheDocument();
    unmount();

    renderApp('/reset-password/jeton-recu?email=amina%40example.test');
    await user.type(await screen.findByLabelText('Nouveau mot de passe'), 'Nouveau-2026');
    await user.type(screen.getByLabelText('Confirmez le mot de passe'), 'Nouveau-2026');
    await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    expect(api.to('POST /auth/reset-password')[0]?.body).toEqual({
      token: 'jeton-recu',
      email: 'amina@example.test',
      password: 'Nouveau-2026',
      password_confirmation: 'Nouveau-2026',
    });
  });
});

describe('protection des routes', () => {
  beforeEach(resetBrowser);

  it.each(['/dashboard', '/profile', '/trips', '/workspace/select'])(
    '%s exige une connexion',
    async (path) => {
      const api = fakeApi({});
      renderApp(path);
      expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
      expect(currentPath()).toBe('/login');
      expect(api.accountRequests()).toHaveLength(0);
    }
  );

  it('renvoie à la connexion quand la session est révoquée', async () => {
    openSession(true);
    fakeApi({ 'GET /user': apiError(401, 'UNAUTHENTICATED') });
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    expect(storedSession()).toBeNull();
  });

  it('interdit le tableau de bord à un compte non vérifié', async () => {
    openSession();
    fakeApi({ 'GET /user': { body: { user: unverified } } });
    renderApp('/dashboard');
    expect(
      await screen.findByRole('heading', { name: 'Confirmez votre adresse e-mail' })
    ).toBeInTheDocument();
  });

  it('évite la connexion quand une session est ouverte', async () => {
    openSession();
    fakeApi(connectedRoutes());
    renderApp('/login');
    expect(
      await screen.findByRole('heading', { name: 'Bonjour Amina Belkacem' })
    ).toBeInTheDocument();
  });
});
