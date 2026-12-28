import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { paginated } from '../../test/catalogData';
import { choose } from '../../test/choose';
import { apiError, connectedRoutes, fakeApi } from '../../test/fakeApi';
import { offer, offerCard, shop } from '../../test/marketData';
import { currentPath, renderApp, resetBrowser } from '../../test/renderApp';
import { marketInfo } from '../../test/storeData';

const page = (offers = [offerCard()], isApproximate = false) => {
  const result = paginated(offers);
  return { ...result, meta: { ...result.meta, is_approximate: isApproximate } };
};
const HOME = { popular: [], newest: [offerCard()], promotions: [], stores: [shop()] };

const visitor = (extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /platform': connectedRoutes()['GET /platform'] ?? { body: {} },
    'GET /market': { body: { data: marketInfo() } },
    'GET /market/home': { body: { data: { ...HOME, categories: [] } } },
    'GET /market/listings': { body: page() },
    'GET /market/listings/montre': { body: { data: offer({ slug: 'montre' }) } },
    'GET /market/stores/atelier': { body: { data: shop({ slug: 'atelier' }) } },
    ...extra,
  });

describe('vitrine de Caba Market', () => {
  beforeEach(resetBrowser);

  it('dit qu’elle n’est pas encore ouverte, sans rien demander d’autre', async () => {
    const api = visitor({ 'GET /market': { body: { data: marketInfo({ is_open: false }) } } });
    renderApp('/market/search');
    expect(
      await screen.findByRole('heading', { name: 'Caba Market ouvre bientôt' })
    ).toBeInTheDocument();
    expect(api.to('GET /market/listings')).toHaveLength(0);
  });

  it('cherche depuis l’en-tête et dit quand le résultat est approché', async () => {
    const api = visitor({ 'GET /market/listings': { body: page([offerCard()], true) } });
    const { user } = renderApp('/market');
    await user.type(
      await screen.findByRole('searchbox', { name: 'Rechercher un produit' }),
      'montr{Enter}'
    );
    expect(
      await screen.findByRole('heading', { name: 'Résultats pour « montr »' })
    ).toBeInTheDocument();
    expect(await screen.findByText(/Aucun produit ne porte exactement ces mots/)).toBeVisible();
    expect(api.to('GET /market/listings')[0]?.params).toMatchObject({ search: 'montr', page: 1 });
  });

  it('garde deux filtres cochés coup sur coup, et coche la case sans attendre les résultats', async () => {
    const api = visitor();
    renderApp('/market/search');
    const filters = within(await screen.findByRole('complementary', { name: 'Filtres' }));
    const [inStock, promo] = [
      filters.getByLabelText('En stock'),
      filters.getByLabelText('En promotion'),
    ];
    // Dans le même geste : la page n'a pas le temps de se redessiner entre les deux
    act(() => {
      inStock.click();
      promo.click();
    });
    expect(inStock).toBeChecked();
    expect(promo).toBeChecked();
    await waitFor(() =>
      expect(api.to('GET /market/listings').at(-1)?.params).toMatchObject({
        in_stock: '1',
        promo: '1',
      })
    );
  });

  it('remet dans l’ordre des prix saisis à l’envers, et retire un filtre d’un geste', async () => {
    const api = visitor();
    const { user } = renderApp('/market/search');
    const filters = within(await screen.findByRole('complementary', { name: 'Filtres' }));
    await user.type(filters.getByLabelText('De'), '5 000');
    await user.type(filters.getByLabelText('À'), '1000,50{Enter}');
    await waitFor(() =>
      expect(api.to('GET /market/listings').at(-1)?.params).toMatchObject({
        min_price: '1000.50',
        max_price: '5000',
      })
    );
    await user.click(await screen.findByRole('button', { name: /Enlever le filtre Dès/ }));
    await waitFor(() =>
      expect(api.to('GET /market/listings').at(-1)?.params).not.toHaveProperty('min_price')
    );
    expect(window.location.search).toBe('?max_price=5000');
  });

  it('montre le prix et le stock de la variante choisie', async () => {
    const variants = [
      {
        id: 'v-1',
        name: 'Noir',
        price: '2500.000000',
        regular_price: null,
        availability: 'low' as const,
        left: 2,
      },
      {
        id: 'v-2',
        name: 'Or',
        price: '3000.000000',
        regular_price: '4000.000000',
        availability: 'in_stock' as const,
        left: null,
      },
    ];
    visitor({
      'GET /market/listings/montre': {
        body: { data: offer({ slug: 'montre', variants, has_range: true, has_variants: true }) },
      },
    });
    const { user } = renderApp('/market/p/montre');
    expect(await screen.findByText('dès')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Or' }));
    expect(screen.queryByText('dès')).not.toBeInTheDocument();
    expect(screen.getByText('−25 %')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Noir' }));
    expect(screen.getByText('Plus que 2')).toBeInTheDocument();
  });

  it('donne le tarif de la wilaya choisie, et s’en souvient', async () => {
    visitor();
    const { user } = renderApp('/market/p/montre');
    const field = await screen.findByLabelText('Livraison dans la wilaya');
    await choose(user, field, '16');
    expect(await screen.findByText('1 à 3 jours', { exact: false })).toBeInTheDocument();
    await choose(user, field, '31');
    expect(screen.getByText('Cette boutique ne livre pas : Oran.')).toBeInTheDocument();
    expect(localStorage.getItem('caba-market-wilaya')).toBe('31');
  });

  it('propose une suite quand une annonce partagée n’est plus en ligne', async () => {
    visitor({ 'GET /market/listings/montre': apiError(404, 'NOT_FOUND') });
    const { user } = renderApp('/market/p/montre');
    expect(
      await screen.findByRole('heading', { name: 'Cette annonce n’est plus en ligne' })
    ).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: 'Tous les produits' })
    );
    expect(currentPath()).toBe('/market/search');
  });

  it('cherche dans une boutique sans sortir de ses produits', async () => {
    const api = visitor();
    const { user } = renderApp('/market/shops/atelier');
    await user.type(await screen.findByLabelText('Rechercher dans cette boutique'), 'cuir');
    await waitFor(() =>
      expect(api.to('GET /market/listings').at(-1)?.params).toMatchObject({
        store: 'atelier',
        search: 'cuir',
      })
    );
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
      'href',
      'https://wa.me/213550123456'
    );
  });
});
