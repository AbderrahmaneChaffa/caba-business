import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makePlatform,
  makeUser,
  type FakeRequest,
} from '../../test/fakeApi';
import {
  currentPath,
  openSession,
  renderApp,
  resetBrowser,
  storedSession,
} from '../../test/renderApp';

const SECRET = {
  secret: 'GEZDGNBVGY3TQOJQ',
  qr_code: 'otpauth://totp/Caba:amina@example.test?secret=GEZDGNBVGY3TQOJQ',
  recovery_codes: ['aaaaa-11111', 'bbbbb-22222'],
};
const protectedUser = makeUser({ two_factor_enabled: true });

const signIn = async (user: ReturnType<typeof renderApp>['user']) => {
  await user.type(await screen.findByLabelText('Adresse e-mail'), 'amina@example.test');
  await user.type(screen.getByLabelText('Mot de passe'), 'Secret-2026');
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
};
const login = ({ body }: FakeRequest) =>
  !body.code
    ? { body: { requires_two_factor: true } }
    : body.code === '123456' || body.code === 'aaaaa-11111'
      ? { body: { user: protectedUser, token: 'jeton-recu' } }
      : apiError(401, 'INVALID_CODE');

describe('connexion avec double authentification', () => {
  beforeEach(resetBrowser);

  it('demande le code après le mot de passe, et n’ouvre rien avant', async () => {
    const api = fakeApi({ ...connectedRoutes(protectedUser), 'POST /auth/login': login });
    const { user } = renderApp('/login');
    await signIn(user);

    const code = await screen.findByLabelText('Code à 6 chiffres');
    expect(storedSession()).toEqual({ session: null, local: null });
    await user.type(code, '000000');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByText(/Ce code n’est pas valable/)).toBeInTheDocument();
    expect(currentPath()).toBe('/login');

    await user.clear(code);
    await user.type(code, '123456');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument();
    expect(api.to('POST /auth/login').at(-1)?.body).toMatchObject({
      email: 'amina@example.test',
      password: 'Secret-2026',
      code: '123456',
    });
  });

  it('accepte un code de secours et permet de revenir en arrière', async () => {
    fakeApi({ ...connectedRoutes(protectedUser), 'POST /auth/login': login });
    const { user } = renderApp('/login');
    await signIn(user);

    await user.click(await screen.findByRole('button', { name: 'Je n’ai pas mon téléphone' }));
    await user.click(screen.getByRole('button', { name: 'Revenir à la connexion' }));
    await user.click(await screen.findByRole('button', { name: 'Se connecter' }));
    await user.click(await screen.findByRole('button', { name: 'Je n’ai pas mon téléphone' }));
    await user.type(screen.getByLabelText('Code de secours'), 'aaaaa-11111');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: /Bonjour/ })).toBeInTheDocument();
  });
});

describe('réglage de la double authentification', () => {
  beforeEach(() => {
    resetBrowser();
    openSession();
  });

  it('s’active avec le mot de passe puis un premier code', async () => {
    const api = fakeApi({
      ...connectedRoutes(),
      'POST /user/two-factor': ({ body }) =>
        body.password === 'Secret-2026' ? { body: SECRET } : apiError(400, 'INVALID_PASSWORD'),
      'POST /user/two-factor/confirm': { body: { user: protectedUser } },
    });
    const { user } = renderApp('/profile');
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();

    await user.click(
      await screen.findByRole('button', { name: 'Activer la double authentification' })
    );
    const dialog = within(await screen.findByRole('dialog'));
    const password = dialog.getByLabelText('Mot de passe actuel');
    await user.type(password, 'faux');
    await user.click(dialog.getByRole('button', { name: 'Activer la double authentification' }));
    expect(await dialog.findByText(/incorrect/)).toBeInTheDocument();
    await user.clear(password);
    await user.type(password, 'Secret-2026');
    await user.click(dialog.getByRole('button', { name: 'Activer la double authentification' }));

    expect(await dialog.findByRole('img', { name: 'QR code à scanner' })).toBeInTheDocument();
    expect(dialog.getByText('GEZD GNBV GY3T QOJQ')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Copier les codes' }));
    expect(copy).toHaveBeenCalledWith('aaaaa-11111\nbbbbb-22222');

    await user.type(dialog.getByLabelText('Code à 6 chiffres'), '123456');
    await user.click(dialog.getByRole('button', { name: 'Confirmer et activer' }));
    expect(await screen.findByText('Activée')).toBeInTheDocument();
    expect(api.to('POST /user/two-factor/confirm')[0]?.body).toEqual({ code: '123456' });
    // La clé ne reste ni affichée ni enregistrée sur l'appareil
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SECRET.secret);
  });

  it('demande un code pour se désactiver', async () => {
    const api = fakeApi({
      ...connectedRoutes(protectedUser),
      'DELETE /user/two-factor': ({ body }) =>
        body.code === '123456' ? { body: { user: makeUser() } } : apiError(400, 'INVALID_CODE'),
    });
    const { user } = renderApp('/profile');
    const label = 'Désactiver la double authentification';

    await user.click(await screen.findByRole('button', { name: label }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Code de vérification'), '1');
    await user.click(dialog.getByRole('button', { name: label }));
    expect(await dialog.findByText(/Ce code n’est pas valable/)).toBeInTheDocument();
    await user.type(dialog.getByLabelText('Code de vérification'), '23456');
    await user.click(dialog.getByRole('button', { name: label }));
    expect(await screen.findByText('Désactivée')).toBeInTheDocument();
    expect(api.to('DELETE /user/two-factor')).toHaveLength(2);
  });
});

describe('inscriptions fermées', () => {
  beforeEach(resetBrowser);

  it('remplace le formulaire par une explication et le contact du support', async () => {
    fakeApi({
      'GET /platform': {
        body: {
          data: makePlatform({ registrations_open: false, support_email: 'aide@example.test' }),
        },
      },
    });
    renderApp('/register');
    expect(await screen.findByText(/inscriptions sont fermées/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText('Nom complet')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'aide@example.test' })).toHaveAttribute(
      'href',
      'mailto:aide@example.test'
    );
  });
});
