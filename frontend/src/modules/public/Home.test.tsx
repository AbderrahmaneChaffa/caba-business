import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { apiError, connectedRoutes, fakeApi, makePlatform, PLANS } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';

describe('page d’accueil', () => {
  beforeEach(resetBrowser);

  it('présente le produit, ses modules et les offres de l’API', async () => {
    fakeApi({
      'GET /plans': { body: { plans: PLANS } },
      'GET /platform': { body: { data: makePlatform() } },
    });
    renderApp('/');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Le vrai coût de ce que vous importez'
    );
    for (const feature of [
      'Achats internationaux',
      'Coût de revient automatique',
      'Dépenses de voyage',
      'Conversion des devises',
      'Marges et prix de vente',
      'Stocks et ventes',
      'Saisie assistée',
    ]) {
      expect(screen.getByRole('heading', { name: feature })).toBeInTheDocument();
    }
    // Tout ce qui est présenté existe
    expect(screen.queryByText('Bientôt disponible')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Starter/ })).toBeInTheDocument();
    expect(screen.getByText(/990 DA/)).toBeInTheDocument();
  });

  it('annonce sans les vendre les fonctions qui ne sont pas encore ouvertes', async () => {
    const platform = makePlatform();
    const [plan] = PLANS;
    fakeApi({
      'GET /platform': {
        body: {
          data: {
            ...platform,
            features: {
              ...platform.features,
              business_assistant: 'coming_soon',
              voice_entry: 'coming_soon',
            },
          },
        },
      },
      'GET /plans': {
        body: { plans: [{ ...plan, features: { voice_assistant: true, multi_currency: true } }] },
      },
    });
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'Saisie assistée Bientôt disponible' })
    ).toBeInTheDocument();
    expect((await screen.findByText('Saisie à la voix')).closest('li')).toHaveTextContent(
      'Bientôt disponible'
    );
    expect(screen.getByText('Opérations de change').closest('li')).not.toHaveTextContent('Bientôt');
  });

  it('mène à l’inscription', async () => {
    fakeApi({ 'GET /plans': { body: { plans: PLANS } } });
    const { user } = renderApp('/');

    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Inscription' }));
    expect(await screen.findByRole('heading', { name: 'Créer un compte' })).toBeInTheDocument();
    expect(currentPath()).toBe('/register');
  });

  it('mène à la connexion', async () => {
    fakeApi({ 'GET /plans': { body: { plans: PLANS } } });
    const { user } = renderApp('/');

    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Connexion' }));
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    expect(currentPath()).toBe('/login');
  });

  it('ouvre le menu mobile et le referme après un choix', async () => {
    fakeApi({ 'GET /plans': { body: { plans: PLANS } } });
    const { user } = renderApp('/');

    const toggle = screen.getByRole('button', { name: 'Ouvrir le menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById('public-menu');
    expect(menu).not.toBeNull();
    await user.click(within(menu as HTMLElement).getByRole('link', { name: 'Tarifs' }));
    expect(document.getElementById('public-menu')).toBeNull();
  });

  it('signale une panne des tarifs et permet de réessayer', async () => {
    let available = false;
    fakeApi({
      'GET /plans': () => (available ? { body: { plans: PLANS } } : apiError(404, 'NOT_FOUND')),
    });
    const { user } = renderApp('/');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Les tarifs n’ont pas pu être chargés.'
    );
    available = true;
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: /Starter/ })).toBeInTheDocument();
  });

  it('recalcule le coût de revient à la saisie', async () => {
    fakeApi({ 'GET /plans': { body: { plans: PLANS } } });
    const { user } = renderApp('/');

    const quantity = screen.getByLabelText('Quantité');
    await user.clear(quantity);
    expect(screen.getByText('Prix de vente conseillé').nextSibling).toHaveTextContent('—');
    await user.type(quantity, '100');
    // 12 × 240 + 180 000 / 100 = 4 680 ; 4 680 / 0,75 = 6 240
    expect(
      screen.getByText('Prix de vente conseillé').nextSibling?.textContent?.replace(/\D/g, '')
    ).toBe('6240');
  });

  it('passe en arabe, de droite à gauche', async () => {
    const api = fakeApi({ 'GET /plans': { body: { plans: PLANS } } });
    const { user } = renderApp('/');

    await user.click(screen.getByRole('button', { name: /Langue/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'العربية' }));
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('اعرف التكلفة الحقيقية');
    expect(api.requests).not.toHaveLength(0);
  });

  it('propose le tableau de bord à un utilisateur connecté', async () => {
    openSession();
    fakeApi(connectedRoutes());
    renderApp('/');

    expect(
      await within(screen.getByRole('banner')).findByRole('link', { name: 'Tableau de bord' })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).queryByRole('link', { name: 'Connexion' })
    ).not.toBeInTheDocument();
  });
});
