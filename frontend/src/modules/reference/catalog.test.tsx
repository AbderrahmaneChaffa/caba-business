import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  UNITS,
  currency,
  paginated,
  product,
  rate,
  supplier,
  unit,
} from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';

const WS = '/workspaces/ws-1';
const ALL = [
  'view_suppliers',
  'create_suppliers',
  'edit_suppliers',
  'delete_suppliers',
  'view_products',
  'create_products',
  'edit_products',
  'delete_products',
  'manage_product_variants',
  'manage_units',
  'manage_currencies',
  'manage_exchange_rates',
  'view_purchases',
  'view_expenses',
  'manage_expense_categories',
];

const routes = (permissions = ALL): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/categories`]: {
    body: { data: [{ id: 'cat-1', name: 'Bijoux', description: null }] },
  },
  [`GET ${WS}/expense-categories`]: { body: { data: [] } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('fournisseurs', () => {
  it('affiche la liste, puis la recherche dans l’adresse et dans l’appel', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/suppliers`]: { body: paginated([supplier()], 60) },
    });
    const { user } = renderApp('/suppliers');

    expect(await screen.findByRole('link', { name: 'Yiwu Trading' })).toHaveAttribute(
      'href',
      '/suppliers/sup-1'
    );
    expect(screen.getByText('Yiwu, Chine')).toBeInTheDocument();
    expect(screen.getByText('Page 1 sur 3 · 60 éléments')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'yiwu');
    await waitFor(() => expect(window.location.search).toBe('?search=yiwu'));
    await waitFor(() =>
      expect(api.to(`GET ${WS}/suppliers`).at(-1)?.params).toMatchObject({ search: 'yiwu' })
    );
  });

  it('propose de créer le premier fournisseur', async () => {
    fakeApi({ ...routes(), [`GET ${WS}/suppliers`]: { body: paginated([]) } });
    renderApp('/suppliers');
    expect(await screen.findByText('Aucun fournisseur')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Nouveau fournisseur' })).toHaveLength(2);
  });

  it('crée un fournisseur : champs vides à null, montant normalisé, premier contact principal', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/suppliers`]: { status: 201, body: { data: supplier() } },
      [`GET ${WS}/suppliers/sup-1`]: { body: { data: supplier() } },
    });
    const { user } = renderApp('/suppliers/new');

    await user.click(await screen.findByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/suppliers`)).toHaveLength(0);

    await user.type(screen.getByLabelText('Nom'), 'Yiwu Trading');
    await user.selectOptions(screen.getByLabelText('Pays'), 'CN');
    await user.type(screen.getByLabelText('Plafond de crédit'), '1 500,50');
    await user.click(screen.getByRole('button', { name: 'Ajouter un contact' }));
    await user.type(screen.getByLabelText('Nom du contact'), 'Li Wei');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(currentPath()).toBe('/suppliers/sup-1'));
    expect(api.to(`POST ${WS}/suppliers`)[0]?.body).toMatchObject({
      name: 'Yiwu Trading',
      code: null,
      country: 'CN',
      credit_limit: '1500.50',
      contacts: [{ id: null, name: 'Li Wei', is_primary: true }],
    });
  });

  it('place l’erreur de l’API sous le champ du bon contact', async () => {
    fakeApi({
      ...routes(),
      [`POST ${WS}/suppliers`]: {
        status: 422,
        body: { errors: { 'contacts.0.email': ['Adresse refusée par le serveur.'] } },
      },
    });
    const { user } = renderApp('/suppliers/new');
    await user.type(await screen.findByLabelText('Nom'), 'F');
    await user.click(screen.getByRole('button', { name: 'Ajouter un contact' }));
    await user.type(screen.getByLabelText('Nom du contact'), 'Li');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await screen.findByText('Adresse refusée par le serveur.');
    const contacts = screen.getByRole('region', { name: 'Contacts' });
    expect(within(contacts).getByLabelText('Adresse e-mail')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  it('demande confirmation avant de supprimer, et explique un refus', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/suppliers/sup-1`]: { body: { data: supplier() } },
      [`DELETE ${WS}/suppliers/sup-1`]: apiError(409, 'IN_USE'),
    });
    const { user } = renderApp('/suppliers/sup-1');

    await user.click(await screen.findByRole('button', { name: 'Supprimer' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(api.to(`DELETE ${WS}/suppliers/sup-1`)).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }));

    expect(await screen.findByText(/Cet élément est déjà utilisé/)).toBeInTheDocument();
    expect(currentPath()).toBe('/suppliers/sup-1');
  });

  it('un rôle en lecture seule consulte sans pouvoir modifier', async () => {
    fakeApi({
      ...routes(['view_suppliers']),
      [`GET ${WS}/suppliers/sup-1`]: { body: { data: supplier() } },
    });
    renderApp('/suppliers/sup-1');
    expect(await screen.findByLabelText('Nom')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });

  it('sans permission, le module est absent du menu et refusé par son adresse', async () => {
    const api = fakeApi(routes(['view_expenses']));
    renderApp('/suppliers');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fournisseurs' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Taux de change' })).toBeInTheDocument();
    expect(api.to(`GET ${WS}/suppliers`)).toHaveLength(0);
  });
});

describe('produits', () => {
  it('crée un produit acheté par cartons de 40', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/products`]: { status: 201, body: { data: product() } },
      [`GET ${WS}/products/prd-1`]: { body: { data: product() } },
    });
    const { user } = renderApp('/products/new');

    await user.type(await screen.findByLabelText('Nom'), 'Montre');
    expect(screen.getByLabelText('Unité de base')).toHaveDisplayValue('Pièce (pcs)');
    await user.click(screen.getByRole('button', { name: 'Ajouter un conditionnement' }));
    const packaging = screen.getByLabelText('Conditionnement');
    // Une douzaine fait toujours 12 pièces : son contenu ne se définit pas
    expect(within(packaging).queryByText('Douzaine (dz)')).not.toBeInTheDocument();
    await user.selectOptions(packaging, 'unit-ctn');
    await user.type(screen.getByLabelText('Contenu (Pièce)'), '40');
    await user.selectOptions(screen.getByLabelText('Unité d’achat habituelle'), 'unit-ctn');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(currentPath()).toBe('/products/prd-1'));
    expect(api.to(`POST ${WS}/products`)[0]?.body).toMatchObject({
      name: 'Montre',
      base_unit_id: 'unit-pcs',
      purchase_unit_id: 'unit-ctn',
      sale_unit_id: null,
      packagings: [{ unit_id: 'unit-ctn', quantity: '40' }],
      variants: [],
    });
  });

  it('affiche le prix par carton et par pièce calculé par l’API, avec le taux utilisé', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/products/prd-1`]: { body: { data: product() } },
      [`POST ${WS}/products/prd-1/cost-preview`]: {
        body: {
          data: {
            quantity: '10',
            base_quantity: '400.000000',
            currency: 'EUR',
            prices: { total: '100.000000', per_unit: '10.000000', per_base_unit: '0.250000' },
            base_currency: 'DZD',
            prices_in_base: {
              total: '25000.000000',
              per_unit: '2500.000000',
              per_base_unit: '62.500000',
            },
            rate: rate(),
          },
        },
      },
    });
    const { user } = renderApp('/products/prd-1');
    const card = await screen.findByRole('region', { name: 'Calculer le prix d’achat unitaire' });

    await user.type(within(card).getByLabelText('Quantité achetée'), '10');
    await user.type(within(card).getByLabelText('Montant total'), '100');
    await user.selectOptions(within(card).getByLabelText('Devise'), 'cur-EUR');
    await user.click(within(card).getByRole('button', { name: 'Calculer' }));

    const perPiece = await within(card).findByRole('row', { name: /Par Pièce/ });
    expect(perPiece).toHaveTextContent('0,25 EUR');
    expect(perPiece).toHaveTextContent('62,5 DA');
    expect(within(card).getByRole('row', { name: /Par Carton/ })).toHaveTextContent('10 EUR');
    expect(within(card).getByText(/Taux utilisé : 250 DA \(Taux payé, /)).toBeInTheDocument();
    expect(api.to(`POST ${WS}/products/prd-1/cost-preview`)[0]?.body).toMatchObject({
      quantity: '10',
      unit_id: 'unit-ctn',
      total: '100',
      currency_id: 'cur-EUR',
    });
  });

  it('sans la permission sur les variantes, elles ne sont pas renvoyées à l’API', async () => {
    const api = fakeApi({
      ...routes(ALL.filter((name) => name !== 'manage_product_variants')),
      [`GET ${WS}/products/prd-1`]: { body: { data: product() } },
      [`PUT ${WS}/products/prd-1`]: { body: { data: product() } },
    });
    const { user } = renderApp('/products/prd-1');
    await user.click(await screen.findByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/products/prd-1`)).toHaveLength(1));
    expect(api.to(`PUT ${WS}/products/prd-1`)[0]?.body).not.toHaveProperty('variants');
  });
});

describe('taux de change', () => {
  const current = {
    data: [
      {
        currency: currency('EUR'),
        rate: rate(),
        official: rate({ id: 'r2', rate_type: 'official', rate: '240.00000000' }),
        gap_percent: '4.17',
      },
      { currency: currency('USD'), rate: null, official: null, gap_percent: null },
    ],
    meta: { date: '2026-12-27', base_currency: 'DZD' },
  };

  it('montre les taux en vigueur et enregistre celui qui manque', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/exchange-rates`]: { body: paginated([rate()]) },
      [`GET ${WS}/exchange-rates/current`]: { body: current },
      [`POST ${WS}/exchange-rates`]: { status: 201, body: { data: rate() } },
    });
    const { user } = renderApp('/exchange-rates');

    expect(await screen.findByText('Officiel : 240 DA, écart +4,17 %')).toBeInTheDocument();
    expect(await screen.findByText('1 EUR = 250 DA')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Saisir le taux USD' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Devise')).toHaveValue('cur-USD');
    await user.type(within(dialog).getByLabelText('Taux : 1 USD en dinars'), '232,5');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/exchange-rates`)[0]?.body).toMatchObject({
      currency_id: 'cur-USD',
      rate: '232.5',
      rate_type: 'actual',
    });
    // La liste et les taux en vigueur sont rechargés
    expect(api.to(`GET ${WS}/exchange-rates/current`).length).toBeGreaterThan(1);
  });

  it('explique l’absence de taux au lieu d’afficher un montant', async () => {
    fakeApi({
      ...routes(['view_expenses']),
      [`GET ${WS}/exchange-rates`]: { body: paginated([]) },
      [`GET ${WS}/exchange-rates/current`]: { body: current },
      [`GET ${WS}/exchange-rates/convert`]: apiError(422, 'RATE_MISSING'),
    });
    const { user } = renderApp('/exchange-rates');
    const converter = await screen.findByRole('region', { name: 'Convertir' });
    await user.type(within(converter).getByLabelText('Montant'), '100');
    await user.selectOptions(await within(converter).findByLabelText('De'), 'cur-USD');
    await user.selectOptions(within(converter).getByLabelText('Vers'), 'cur-DZD');
    await user.click(within(converter).getByRole('button', { name: 'Convertir' }));

    expect(await within(converter).findByRole('alert')).toHaveTextContent(
      'Aucun taux de change n’est enregistré à cette date.'
    );
    expect(screen.queryByRole('button', { name: 'Ajouter un taux' })).not.toBeInTheDocument();
  });
});

describe('données de base', () => {
  it('les lignes fournies ne se modifient pas, celles de l’entreprise si', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/units`]: {
        body: { data: [...UNITS, unit('pal', { id: 'u-pal', name: 'Palette', is_shared: false })] },
      },
      [`PUT ${WS}/units/u-pal`]: { body: { data: unit('pal') } },
    });
    const { user } = renderApp('/reference');

    expect(await screen.findByText('Pièce (pcs)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Modifier Pièce/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Modifier Palette (pal)' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText('Nom');
    await user.clear(name);
    await user.type(name, 'Grande palette');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/units/u-pal`)[0]?.body).toEqual({
        name: 'Grande palette',
        symbol: 'pal',
        type: 'count',
        base_factor: null,
        is_active: true,
      })
    );
  });

  it('traduit les noms fournis et affiche l’interface de droite à gauche en arabe', async () => {
    localStorage.setItem('locale', 'ar');
    fakeApi(routes());
    const { user } = renderApp('/reference');
    expect(await screen.findByText('قطعة (pcs)')).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    await user.click(screen.getByRole('tab', { name: 'العملات' }));
    expect(await screen.findByText(/^EUR · /)).toHaveTextContent('يورو');
  });
});

it('changer d’espace n’affiche jamais les données de l’ancien', async () => {
  const other = makeWorkspace({ id: 'ws-2', name: 'Deuxième', permissions: ALL });
  let release: () => void = () => {};
  fakeApi({
    ...routes(),
    'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions: ALL }), other] } },
    'GET /workspaces/ws-2/dashboard': { status: 500 },
    [`GET ${WS}/suppliers`]: { body: paginated([supplier()]) },
    'GET /workspaces/ws-2/suppliers': () =>
      new Promise((resolve) => (release = () => resolve({ body: paginated([]) }))),
  });
  const { useWorkspaceStore } = await import('../../store/workspaceStore');
  useWorkspaceStore.getState().setCurrentWorkspaceId('ws-1');
  renderApp('/suppliers');
  await screen.findByRole('link', { name: 'Yiwu Trading' });

  useWorkspaceStore.getState().setCurrentWorkspaceId('ws-2');
  await waitFor(() =>
    expect(screen.queryByRole('link', { name: 'Yiwu Trading' })).not.toBeInTheDocument()
  );
  release();
  expect(await screen.findByText('Aucun fournisseur')).toBeInTheDocument();
});
