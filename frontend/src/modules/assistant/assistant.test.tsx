import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assistantStatus,
  draftLine,
  expenseDraft,
  heard,
  purchaseDraft,
  saleDraft,
} from '../../test/assistantData';
import {
  CURRENCIES,
  UNITS,
  expense,
  expenseCategory,
  paginated,
  paymentMethod,
  product,
  purchase,
  supplier,
} from '../../test/catalogData';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makePlatform,
  makeWorkspace,
} from '../../test/fakeApi';
import { priceAdvice, profitOverview, tripProfit } from '../../test/profitData';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { customer, customerOption, sale, saleHint } from '../../test/saleData';
import { productStock, warehouse } from '../../test/stockData';
import * as pages from './pages';
import { choose } from '../../test/choose';

vi.mock('./pages', async (original) => ({
  ...(await original<typeof pages>()),
  // jsdom ne dessine pas les images ; la vraie préparation est vérifiée dans un navigateur
  preparePages: vi.fn(),
}));

const WS = '/workspaces/ws-1';
const TEXT = `POST ${WS}/assistant/text`;
const DOCUMENT = `POST ${WS}/assistant/document`;
const STAFF = [
  'view_trips',
  'view_suppliers',
  'create_suppliers',
  'view_products',
  'create_products',
  'view_purchases',
  'create_purchases',
  'edit_purchases',
  'view_expenses',
  'create_expenses',
  'edit_expenses',
  'view_sales',
  'create_sales',
  'edit_sales',
  'manage_customers',
  'view_inventory',
  'use_ai_extraction',
  'use_voice_assistant',
  'view_ai_usage',
];
const OWNER = [
  ...STAFF,
  'approve_expenses',
  'manage_landed_costs',
  'manage_price_suggestions',
  'manage_profitability',
];
type Routes = Parameters<typeof fakeApi>[0];

const routes = (permissions = OWNER, status = assistantStatus()): Routes => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/assistant`]: { body: { data: status } },
  [`GET ${WS}/assistant/usage`]: {
    body: {
      data: {
        used: 12_000,
        maximum: 200_000,
        people: [{ id: 'user-1', name: 'Amina Belkacem', count: 9, failed: 1, tokens: 12_000 }],
      },
    },
  },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/units`]: { body: { data: UNITS } },
  [`GET ${WS}/payment-methods`]: { body: { data: [paymentMethod()] } },
  [`GET ${WS}/expense-categories`]: {
    body: { data: [expenseCategory(), expenseCategory({ id: 'cat-freight', slug: 'transport' })] },
  },
  [`GET ${WS}/suppliers/options`]: { body: { data: [supplier()] } },
  [`GET ${WS}/trips/options`]: {
    body: {
      data: ['Istanbul', 'Istanbul été'].map((name, index) => ({
        id: `trip-${index + 1}`,
        code: `TRP-000${index + 1}`,
        name,
        status: 'in_progress',
        currency_id: null,
      })),
    },
  },
  [`GET ${WS}/customers/options`]: { body: { data: [customerOption()] } },
  [`GET ${WS}/warehouses`]: { body: { data: [warehouse()] } },
  [`GET ${WS}/products/options`]: { body: { data: [product()] } },
  [`GET ${WS}/sales/hint`]: { body: { data: saleHint() } },
  [`GET ${WS}/purchases`]: { body: { ...paginated([]), totals: {} } },
  [`GET ${WS}/expenses`]: {
    body: { ...paginated([]), totals: { count: 0, total_dzd: '45000.000000' } },
  },
  [`GET ${WS}/exchange-rates/suggest`]: {
    body: { data: { rate: '250.00000000', origin: 'trip_exchanges', official_rate: null } },
  },
  ...Object.fromEntries(
    ['purchases/pur-1/receptions', 'purchases/pur-1/documents', 'expenses/exp-1/documents'].map(
      (path) => [`GET ${WS}/${path}`, { body: { data: [] } }]
    )
  ),
});

const prepared = (kind: string, draft: unknown, notices: unknown[] = []) => ({
  body: { data: { kind, allowed: true, draft, notices } },
});

/** Écrit une phrase et demande la préparation. */
async function say(user: ReturnType<typeof renderApp>['user'], sentence: string) {
  await user.type(await screen.findByLabelText(/Décrivez l’opération/), sentence);
  await user.click(screen.getByRole('button', { name: 'Préparer' }));
}

beforeEach(() => {
  resetBrowser();
  openSession();
  URL.createObjectURL = vi.fn(() => 'blob:page');
  URL.revokeObjectURL = vi.fn();
});

describe('une phrase', () => {
  it('ouvre un achat prérempli, sans rien enregistrer avant la personne', async () => {
    const api = fakeApi({
      ...routes(),
      [TEXT]: prepared('purchase', purchaseDraft(), [
        { code: 'packaging_differs', name: 'Montre', unit: 'ctn', said: '48', known: '40' },
        { code: 'duplicate', label: 'PUR-0009', page: 'purchases', id: 'pur-9' },
      ]),
      [`POST ${WS}/purchases`]: { status: 201, body: { data: purchase() } },
    });
    const { user } = renderApp('/assistant');
    await say(user, 'J’ai acheté 10 cartons de montres');

    expect(await screen.findByText('Prérempli par l’assistant')).toBeInTheDocument();
    expect(currentPath()).toBe('/purchases/new');
    expect(api.to(TEXT)[0]?.body).toEqual({
      text: 'J’ai acheté 10 cartons de montres',
      source: 'text',
    });
    expect(screen.getByText('J’ai acheté 10 cartons de montres')).toBeInTheDocument();
    expect(screen.getByText(/48 pièces par ctn annoncées, 40 sur la fiche/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir PUR-0009' })).toHaveAttribute(
      'href',
      '/purchases/pur-9'
    );

    expect(screen.getByLabelText('Fournisseur')).toHaveAttribute('data-value', 'sup-1');
    expect(screen.getByText('Indiqué : « yiwu »')).toBeInTheDocument();
    expect(screen.getByLabelText('Date de commande')).toHaveValue('20/12/2026');
    expect(screen.getByLabelText('Devise')).toHaveAttribute('data-value', 'cur-EUR');
    expect(screen.getByRole('combobox', { name: 'Produit 1' })).toHaveValue('Montre (PRD-0001)');
    expect(screen.getByText('400 pcs')).toBeInTheDocument();
    // 400 pièces à 2,50 €, plus 12 € de transport
    expect(screen.getAllByRole('status').at(-1)).toHaveTextContent(/Total1\s012 EUR/);
    expect(api.requests.filter(({ method }) => method !== 'GET')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Enregistrer la commande' }));
    await waitFor(() => expect(currentPath()).toBe('/purchases/pur-1'));
    expect(api.to(`POST ${WS}/purchases`)[0]?.body).toMatchObject({
      supplier_id: 'sup-1',
      order_date: '2026-12-20',
      exchange_rate: '251',
      supplier_invoice_number: 'F-77',
      shipping_cost: '12',
      items: [
        {
          product_id: 'prd-1',
          unit_id: 'unit-ctn',
          quantity: '10',
          unit_price: '2.5',
          price_basis: 'base',
        },
      ],
    });
    expect(JSON.stringify(api.to(`POST ${WS}/purchases`)[0]?.body)).not.toContain('heard');
  });

  it('laisse choisir une fiche ambiguë et crée un fournisseur inconnu en un geste', async () => {
    const bag = product({ id: 'prd-2', code: 'PRD-0002', name: 'Sac', packagings: [] });
    let suppliers = [supplier()];
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/suppliers/options`]: () => ({ body: { data: suppliers } }),
      [`POST ${WS}/products`]: {
        status: 201,
        body: { data: product({ id: 'prd-9', code: 'PRD-0009', name: 'coques' }) },
      },
      [`POST ${WS}/suppliers`]: ({ body }) => {
        const created = supplier({ id: 'sup-9', name: String(body.name), code: 'SUP-0009' });
        suppliers = [...suppliers, created];
        return { status: 201, body: { data: created } };
      },
      [TEXT]: prepared(
        'purchase',
        purchaseDraft({
          supplier: heard({ heard: 'Saatçi' }),
          trip: heard({
            heard: 'Istanbul',
            candidates: [
              { id: 'trip-1', name: 'Istanbul' },
              { id: 'trip-2', name: 'Istanbul été' },
            ],
          }),
          items: [
            draftLine({ product: null, candidates: [product(), bag] }),
            draftLine({ heard: 'coques', product: null, pieces_per_unit: '24' }),
          ],
        })
      ),
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Achat chez Saatçi');

    await user.click(await screen.findByRole('button', { name: 'Créer « Saatçi »' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Fournisseur')).toHaveAttribute('data-value', 'sup-9')
    );
    expect(api.to(`POST ${WS}/suppliers`)[0]?.body).toEqual({ name: 'Saatçi' });
    await user.click(screen.getByRole('button', { name: 'Istanbul été' }));
    expect(screen.getByLabelText('Voyage')).toHaveAttribute('data-value', 'trip-2');

    // Le sac ne se vend pas en cartons : l'unité entendue n'est pas remplacée en silence
    await user.click(screen.getByRole('button', { name: 'Sac' }));
    expect(screen.getByLabelText('Unité')).toHaveAttribute('data-value', '');
    expect(screen.getByLabelText('Quantité')).toHaveValue('10');

    // Un produit inconnu se crée sur place, avec le contenu de son carton
    await user.click(screen.getByRole('button', { name: 'Créer « coques »' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Nom')).toHaveValue('coques');
    const content = within(dialog).getByLabelText(/^Contenu d’une unité/);
    expect(content).toHaveValue('24');
    await user.clear(content);
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(dialog).findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    await user.type(content, '25');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/products`)[0]?.body).toEqual({
      name: 'coques',
      base_unit_id: 'unit-pcs',
      purchase_unit_id: 'unit-ctn',
      packagings: [{ unit_id: 'unit-ctn', quantity: '25' }],
    });
    expect(screen.getByRole('combobox', { name: 'Produit 2' })).toHaveValue('coques (PRD-0009)');
    expect(screen.getAllByLabelText('Unité')[1]).toHaveAttribute('data-value', 'unit-ctn');

    await user.click(screen.getByRole('button', { name: 'Enregistrer la commande' }));
    // Il manque l'unité du sac, et elle seule
    expect(await screen.findAllByText('Ce champ est obligatoire.')).toHaveLength(1);
    expect(api.to(`POST ${WS}/purchases`)).toHaveLength(0);
  });

  it('garde le carton entendu quand le produit choisi en a un', async () => {
    fakeApi({
      ...routes(),
      [TEXT]: prepared(
        'purchase',
        purchaseDraft({
          items: [draftLine({ product: null, candidates: [product({ purchase_unit_id: null })] })],
        })
      ),
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Dix cartons de montres');
    await user.click(await screen.findByRole('button', { name: 'Montre' }));
    expect(screen.getByLabelText('Unité')).toHaveAttribute('data-value', 'unit-ctn');
  });

  it('prépare une vente à crédit pour un client à créer', async () => {
    const api = fakeApi({
      ...routes(),
      [TEXT]: prepared(
        'sale',
        saleDraft({
          customer: heard({ heard: 'Karim' }),
          received: 'part',
          received_amount: '5000',
          due_date: '2027-01-15',
        })
      ),
      [`POST ${WS}/customers`]: { status: 201, body: { data: customer({ name: 'Karim' }) } },
      [`POST ${WS}/sales`]: { status: 201, body: { data: sale() } },
      [`GET ${WS}/sales/sale-1`]: { body: { data: sale() } },
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Karim a pris 5 montres, il a donné 5 000');

    expect(await screen.findByText('Aucune fiche ne ressemble à « Karim ».')).toBeInTheDocument();
    expect(screen.getByLabelText('Il paie une partie')).toBeChecked();
    expect(screen.getByLabelText('Montant reçu')).toHaveValue('5000');
    await user.click(screen.getByRole('button', { name: 'Nouveau client' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Nom')).toHaveValue('Karim');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Confirmer la vente' }));
    await waitFor(() =>
      expect(api.to(`POST ${WS}/sales`)[0]?.body).toMatchObject({
        customer_id: 'cus-1',
        due_date: '2027-01-15',
        items: [{ quantity: '5', unit_price: '2500' }],
        payment: { amount: '5000' },
      })
    );
  });

  it('ne reprend un brouillon ni après l’enregistrement, ni dans un formulaire ouvert à la main', async () => {
    fakeApi({ ...routes(), [TEXT]: prepared('expense', expenseDraft()) });
    const { user } = renderApp('/assistant');
    await say(user, 'Taxi 45 euros');
    expect(await screen.findByLabelText('Montant')).toHaveValue('45');

    // La phrase se corrige sans être retapée
    await user.click(screen.getByRole('link', { name: 'Corriger la phrase et recommencer' }));
    expect(await screen.findByLabelText(/Décrivez l’opération/)).toHaveValue('Taxi 45 euros');
    await user.click(screen.getByRole('link', { name: 'Nouvelle dépense' }));
    expect(await screen.findByLabelText('Montant')).toHaveValue('');
    expect(screen.queryByText('Prérempli par l’assistant')).not.toBeInTheDocument();
  });
});

describe('une photo', () => {
  const photo = new File(['photo'], 'recu.jpg', { type: 'image/jpeg' });
  const page = new Blob(['reduite'], { type: 'image/jpeg' });

  it('préremplit la dépense, puis rejoint sa fiche', async () => {
    vi.mocked(pages.preparePages).mockResolvedValue({
      pages: [page],
      skipped: 2,
      checksum: 'ab12',
    });
    const api = fakeApi({
      ...routes(),
      [DOCUMENT]: prepared('expense', expenseDraft()),
      [`POST ${WS}/expenses`]: { status: 201, body: { data: expense() } },
      [`GET ${WS}/expenses/exp-1`]: { body: { data: expense() } },
      [`POST ${WS}/expenses/exp-1/documents`]: { status: 201, body: { data: {} } },
    });
    const { user } = renderApp('/assistant');
    await user.click(await screen.findByLabelText('Reçu ou facture d’une dépense'));
    await user.upload(screen.getByLabelText('Prendre ou choisir une photo'), photo);
    expect(await screen.findByAltText('Page 1')).toBeInTheDocument();
    expect(screen.getByText(/2 pages de ce document ne seront pas lues/)).toBeInTheDocument();
    const form = screen.getByRole('form', { name: 'Photo ou PDF' });
    await user.click(within(form).getByRole('button', { name: 'Préparer' }));

    expect(await screen.findByLabelText('Payé à')).toHaveValue('Taksi Yılmaz');
    expect(api.to(DOCUMENT)[0]?.body).toMatchObject({ kind: 'expense', checksum: 'ab12' });
    expect(screen.getByLabelText('Catégorie')).toHaveAttribute('data-value', 'cat-freight');
    expect(screen.getByAltText('Page 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(currentPath()).toBe('/expenses/exp-1'));
    const sent = api.to(`POST ${WS}/expenses/exp-1/documents`)[0]?.body;
    expect(sent?.type).toBe('receipt');
    expect((sent?.file as File).name).toBe('recu.jpg');
  });

  it('dit si le document n’a pas pu être joint, sans perdre l’achat', async () => {
    vi.mocked(pages.preparePages).mockResolvedValue({ pages: [page], skipped: 0, checksum: null });
    fakeApi({
      ...routes(),
      [DOCUMENT]: prepared('purchase', purchaseDraft()),
      [`POST ${WS}/purchases`]: { status: 201, body: { data: purchase() } },
      [`GET ${WS}/purchases/pur-1`]: { body: { data: purchase() } },
      [`POST ${WS}/purchases/pur-1/documents`]: apiError(403, 'QUOTA_EXCEEDED'),
    });
    const { user } = renderApp('/assistant');
    await user.upload(await screen.findByLabelText('Prendre ou choisir une photo'), photo);
    await screen.findByAltText('Page 1');
    const form = screen.getByRole('form', { name: 'Photo ou PDF' });
    await user.click(within(form).getByRole('button', { name: 'Préparer' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer la commande' }));
    expect(await screen.findByText(/le document n’a pas pu y être joint/)).toBeInTheDocument();
    expect(currentPath()).toBe('/purchases/pur-1');
  });

  it('refuse un fichier illisible', async () => {
    vi.mocked(pages.preparePages).mockRejectedValue(new Error('illisible'));
    fakeApi(routes());
    const { user } = renderApp('/assistant');
    await user.upload(await screen.findByLabelText('Prendre ou choisir une photo'), photo);
    expect(await screen.findByText(/Ce fichier ne peut pas être ouvert/)).toBeInTheDocument();
  });
});

describe('une question', () => {
  const asks = (topic: string, rest: object) => ({
    body: { data: { kind: 'question', allowed: true, topic, ...rest } },
  });

  it('montre les chiffres de l’application, après avoir demandé de qui il s’agit', async () => {
    const candidates = [
      { id: 'cus-1', name: 'Karim Benali' },
      { id: 'cus-2', name: 'Karim Saïdi' },
    ];
    fakeApi({
      ...routes(),
      [TEXT]: asks('customer_balance', { subject: heard({ heard: 'Karim', candidates }) }),
      [`GET ${WS}/customers/cus-1`]: { body: { data: customer({ name: 'Karim Benali' }) } },
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Combien me doit Karim ?');
    await user.click(await screen.findByRole('button', { name: 'Karim Benali' }));
    expect(await screen.findByText('Reste à payer')).toBeInTheDocument();
    expect(screen.getByText('Reste à payer').nextSibling).toHaveTextContent(/30\s000 DA/);
    expect(screen.getByRole('link', { name: 'Voir le détail' })).toHaveAttribute(
      'href',
      '/customers/cus-1'
    );
  });

  it.each([
    ['product_stock', { [`GET ${WS}/inventory/stock/prd-1`]: productStock() }, 'Montre'],
    ['trip_result', { [`GET ${WS}/profitability/trips/trip-1`]: tripProfit() }, 'Rentabilité'],
    [
      'product_price',
      { [`GET ${WS}/products/prd-1/prices`]: priceAdvice() },
      'Coût de revient du dernier arrivage',
    ],
  ])('répond sur %s', async (topic, replies, expected) => {
    const id = topic === 'trip_result' ? 'trip-1' : 'prd-1';
    fakeApi({
      ...routes(),
      [TEXT]: asks(topic, { subject: heard({ heard: 'x', match: { id, name: 'X' } }) }),
      ...Object.fromEntries(
        Object.entries(replies).map(([route, data]) => [route, { body: { data } }])
      ),
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Une question');
    expect((await screen.findAllByText(expected)).length).toBeGreaterThan(0);
  });

  it('répond sur une période, avec le lien vers le détail', async () => {
    const period = { from: '2026-12-01', to: '2026-12-27' };
    const api = fakeApi({
      ...routes(),
      [TEXT]: asks('expenses', period),
      [`GET ${WS}/profitability`]: { body: { data: profitOverview() } },
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Combien ai-je dépensé ce mois-ci ?');
    expect(await screen.findByText(/45\s000 DA/)).toBeInTheDocument();
    expect(api.to(`GET ${WS}/expenses`)[0]?.params).toMatchObject(period);
    await user.click(screen.getByRole('link', { name: 'Voir le détail' }));
    expect(await screen.findByLabelText('Du')).toHaveValue('01/12/2026');
  });

  it.each([
    [{ kind: 'other' }, /Aucune opération n’a été reconnue/],
    [{ kind: 'purchase', allowed: false }, /Votre rôle ne permet pas/],
    [{ kind: 'question', topic: 'profit', allowed: false }, /Votre rôle ne donne pas accès/],
  ])('explique pourquoi rien ne s’ouvre : %o', async (data, message) => {
    fakeApi({ ...routes(), [TEXT]: { body: { data } } });
    const { user } = renderApp('/assistant');
    await say(user, 'Bonjour tout le monde');
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(currentPath()).toBe('/assistant');
  });
});

describe('disponibilité', () => {
  const SOON = {
    voice_entry: 'coming_soon',
    invoice_reading: 'coming_soon',
    business_assistant: 'coming_soon',
    document_recognition: 'coming_soon',
    price_suggestions: 'coming_soon',
    online_store: 'coming_soon',
  } as const;
  const planned = () => screen.getByRole('region', { name: 'Ce que l’assistant fera pour vous' });

  it('annonce les fonctions prévues tant qu’aucun service n’est branché', async () => {
    const calls = fakeApi({
      ...routes(OWNER, assistantStatus({ state: 'coming_soon' })),
      'GET /platform': { body: { data: makePlatform({ features: SOON }) } },
    });
    renderApp('/assistant');
    await screen.findByRole('heading', { name: 'Ce que l’assistant fera pour vous' });
    expect(within(planned()).getAllByText('Bientôt disponible')).toHaveLength(5);
    // Rien ne laisse croire qu'une phrase, une dictée ou une photo sera lue
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Préparer|Dicter|photo/ })).not.toBeInTheDocument();
    expect(calls.to(`GET ${WS}/assistant/usage`)).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Nouvel achat' })).toHaveAttribute(
      'href',
      '/purchases/new'
    );
    expect(screen.getByRole('link', { name: /^Assistant.*Bientôt/ })).toBeInTheDocument();
  });

  it('propose la saisie à la main quand l’administration a mis l’assistant en pause', async () => {
    fakeApi({
      ...routes(OWNER, assistantStatus({ state: 'disabled' })),
      'GET /platform': {
        body: {
          data: makePlatform({
            features: { ...SOON, voice_entry: 'disabled', invoice_reading: 'disabled' },
          }),
        },
      },
    });
    renderApp('/assistant');
    await screen.findByText(/en pause le temps d’une vérification/);
    expect(within(planned()).getAllByText('En pause')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Préparer' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nouvel achat' })).toHaveAttribute(
      'href',
      '/purchases/new'
    );
  });

  it('annonce une panne, un forfait épuisé, et laisse arrêter une lecture', async () => {
    let reply: 'wait' | ReturnType<typeof apiError> = apiError(503, 'AI_UNAVAILABLE');
    let release = () => {};
    fakeApi({
      ...routes(),
      [TEXT]: () =>
        reply === 'wait'
          ? new Promise((resolve) => {
              release = () => resolve(prepared('expense', expenseDraft()));
            })
          : reply,
    });
    const { user } = renderApp('/assistant');
    await say(user, 'Taxi 45 euros');
    expect(await screen.findByText(/L’assistant n’a pas répondu/)).toBeInTheDocument();
    reply = apiError(403, 'AI_QUOTA_EXCEEDED');
    await user.click(screen.getByRole('button', { name: 'Préparer' }));
    expect(
      await screen.findByText(/forfait mensuel de l’assistant est épuisé/)
    ).toBeInTheDocument();

    reply = 'wait';
    await user.click(screen.getByRole('button', { name: 'Préparer' }));
    await user.click(await screen.findByRole('button', { name: 'Annuler' }));
    // La réponse arrivée après l'arrêt n'ouvre rien
    await act(async () => release());
    expect(currentPath()).toBe('/assistant');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Préparer' })).toBeEnabled();
  });

  it('dit ce que l’offre ne comprend pas, et où partent les données', async () => {
    fakeApi(
      routes(OWNER, assistantStatus({ features: { text: true, voice: false, document: false } }))
    );
    renderApp('/assistant');
    expect(await screen.findByText(/ne comprend pas le bouton Dicter/)).toBeInTheDocument();
    expect(screen.getByText(/ne comprend pas la lecture des photos/)).toBeInTheDocument();
    expect(screen.getByText(/est envoyée à NVIDIA/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Prendre ou choisir une photo')).not.toBeInTheDocument();
    expect(await screen.findByText('6 % du forfait mensuel utilisé')).toBeInTheDocument();
    expect(screen.getByText('9 demandes, 1 sans réponse')).toBeInTheDocument();
  });

  it('reste fermé à un rôle sans ce droit, et suit l’ancienne adresse', async () => {
    fakeApi(routes(['view_expenses']));
    renderApp('/voice-assistant');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(currentPath()).toBe('/assistant');
    expect(screen.queryByRole('link', { name: 'Assistant' })).not.toBeInTheDocument();
  });
});

describe('dictée', () => {
  class FakeRecognition {
    static last: FakeRecognition;
    lang = '';
    onresult?: (event: object) => void;
    onerror?: (event: object) => void;
    onend?: () => void;
    constructor() {
      FakeRecognition.last = this;
    }
    start() {}
    stop() {
      this.onend?.();
    }
    abort() {}
    hear(transcript: string) {
      this.onresult?.({ results: [[{ transcript }]] });
    }
  }

  beforeEach(() => {
    Object.assign(window, { webkitSpeechRecognition: FakeRecognition });
  });
  afterEach(() => {
    Object.assign(window, { webkitSpeechRecognition: undefined });
  });

  it('écrit la phrase entendue, que la personne relit avant de l’envoyer', async () => {
    const api = fakeApi({ ...routes(), [TEXT]: { body: { data: { kind: 'other' } } } });
    const { user } = renderApp('/assistant');
    await choose(user, await screen.findByLabelText('Langue parlée'), 'ar-DZ');
    await user.click(screen.getByRole('button', { name: 'Dicter' }));
    expect(FakeRecognition.last.lang).toBe('ar-DZ');
    act(() => FakeRecognition.last.hear('شريت ساعات'));
    expect(screen.getByText('شريت ساعات')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Préparer' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Terminer' }));
    const field = screen.getByLabelText(/Décrivez l’opération/);
    expect(field).toHaveValue('شريت ساعات');
    await user.type(field, ' 5');
    await user.click(screen.getByRole('button', { name: 'Préparer' }));
    await waitFor(() =>
      expect(api.to(TEXT)[0]?.body).toEqual({ text: 'شريت ساعات 5', source: 'voice' })
    );
  });

  it('explique un micro bloqué', async () => {
    fakeApi(routes());
    const { user } = renderApp('/assistant');
    await user.click(await screen.findByRole('button', { name: 'Dicter' }));
    act(() => {
      FakeRecognition.last.onerror?.({ error: 'not-allowed' });
      FakeRecognition.last.onend?.();
    });
    expect(screen.getByText(/Le micro est bloqué/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dicter' })).toBeEnabled();
  });
});
