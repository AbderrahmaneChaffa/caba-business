import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  currency,
  exchange,
  paginated,
  trip,
  tripSummary,
} from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { choicesOf, choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const MANAGER = [
  'view_trips',
  'create_trips',
  'edit_trips',
  'delete_trips',
  'manage_exchange_rates',
  'view_purchases',
  'view_expenses',
];

const routes = (permissions = MANAGER): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/currencies`]: { body: { data: CURRENCIES } },
  [`GET ${WS}/expense-categories`]: {
    body: {
      data: [
        {
          id: 'cat-1',
          name: 'Transport',
          slug: 'transport-shipping',
          is_active: true,
          is_shared: true,
        },
      ],
    },
  },
  [`GET ${WS}/trips/options`]: {
    body: {
      data: [
        {
          id: 'trip-1',
          code: 'TRP-0001',
          name: 'Istanbul',
          status: 'planned',
          currency_id: 'cur-EUR',
        },
        {
          id: 'trip-2',
          code: 'TRP-0002',
          name: 'Ancien',
          status: 'cancelled',
          currency_id: 'cur-EUR',
        },
      ],
    },
  },
  [`GET ${WS}/trips/trip-1`]: { body: { data: trip() } },
  [`GET ${WS}/trips/trip-1/documents`]: { body: { data: [] } },
  [`GET ${WS}/trips/trip-1/summary`]: { body: { data: tripSummary() } },
  [`GET ${WS}/expenses`]: { body: paginated([]) },
  [`GET ${WS}/exchange-rates`]: { body: paginated([]) },
  [`GET ${WS}/exchange-rates/suggest`]: {
    body: { data: { rate: '250.00000000', origin: 'workspace', official_rate: '240.00000000' } },
  },
  [`GET ${WS}/currency-exchanges`]: { body: paginated([]) },
  [`GET ${WS}/currency-exchanges/summary`]: { body: { data: [] } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('voyages', () => {
  it('liste les voyages et filtre par statut', async () => {
    const api = fakeApi({ ...routes(), [`GET ${WS}/trips`]: { body: paginated([trip()]) } });
    const { user } = renderApp('/trips');

    const row = (await screen.findByRole('link', { name: 'Istanbul' })).closest('tr');
    expect(row).toHaveTextContent('Istanbul, Turquie');
    expect(row).toHaveTextContent('Prévu');
    expect(row).toHaveTextContent(/900\s000 DA/);
    await choose(user, screen.getByLabelText('Statut'), 'in_progress');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/trips`).at(-1)?.params).toMatchObject({ status: 'in_progress' })
    );
  });

  it('crée un voyage avec un budget par catégorie', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/trips`]: { status: 201, body: { data: trip() } },
    });
    const { user } = renderApp('/trips/new');

    await user.type(await screen.findByLabelText('Nom'), 'Istanbul');
    await choose(user, screen.getByLabelText('Pays'), 'TR');
    await choose(user, screen.getByLabelText('Devise principale'), 'cur-EUR');
    await user.type(screen.getByLabelText('Budget total (DA)'), '900 000,50');
    await user.click(screen.getByRole('button', { name: 'Ajouter une catégorie' }));
    await choose(user, screen.getByLabelText('Catégorie'), 'cat-1');
    await user.type(screen.getByLabelText('Montant (DA)'), '80000');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(currentPath()).toBe('/trips/trip-1'));
    expect(api.to(`POST ${WS}/trips`)[0]?.body).toMatchObject({
      name: 'Istanbul',
      destination_country: 'TR',
      currency_id: 'cur-EUR',
      departure_date: null,
      budget_amount: '900000.50',
      budgets: [{ expense_category_id: 'cat-1', budgeted_amount: '80000' }],
    });
  });

  it('la fiche détaille le budget et propose les étapes suivantes', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/trips/trip-1/status`]: {
        body: { data: trip({ status: 'in_progress', next_statuses: ['completed', 'cancelled'] }) },
      },
    });
    const { user } = renderApp('/trips/trip-1');

    const budget = await screen.findByRole('region', { name: 'Budget' });
    await waitFor(() =>
      expect(budget).toHaveTextContent(/Transport et expédition0 DA sur 80\s000 DA/)
    );
    expect(budget).toHaveTextContent(/Marchandise et autres frais0 DA sur 820\s000 DA/);

    await user.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(await screen.findByRole('button', { name: 'Terminer' })).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/trips/trip-1/status`)[0]?.body).toEqual({ status: 'in_progress' });
  });

  it('demande confirmation avant d’annuler, puis bloque les nouvelles opérations', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/trips/trip-1/status`]: {
        body: { data: trip({ status: 'cancelled', next_statuses: ['planned'] }) },
      },
    });
    const { user } = renderApp('/trips/trip-1');

    await user.click(await screen.findByRole('button', { name: 'Annuler le voyage' }));
    expect(api.to(`PUT ${WS}/trips/trip-1/status`)).toHaveLength(0);
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler le voyage' }));

    expect(await screen.findByText(/n’accepte plus d’opération/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nouvelle opération' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rétablir' })).toBeInTheDocument();
  });

  it('un simple lecteur consulte sans pouvoir modifier', async () => {
    fakeApi(routes(['view_trips']));
    renderApp('/trips/trip-1');
    expect(await screen.findByRole('heading', { name: 'Istanbul' })).toBeInTheDocument();
    for (const name of ['Démarrer', 'Annuler le voyage', 'Supprimer', 'Ajouter un fichier'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Change et taux' })).not.toBeInTheDocument();
  });

  it('envoie une pièce jointe et explique un refus', async () => {
    let refused = true;
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/trips/trip-1/documents`]: () =>
        refused
          ? { status: 422, body: { errors: { file: ['Le fichier dépasse 10 Mo.'] } } }
          : { status: 201, body: { data: {} } },
    });
    const { user } = renderApp('/trips/trip-1');
    await screen.findByText('Aucun fichier.');
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    const file = new File(['x'], 'visa.pdf', { type: 'application/pdf' });

    await user.upload(input, file);
    expect(await screen.findByText('Le fichier dépasse 10 Mo.')).toBeInTheDocument();
    refused = false;
    await choose(user, screen.getByLabelText('Type de document'), 'receipt');
    await user.upload(input, file);
    await waitFor(() => expect(api.to(`POST ${WS}/trips/trip-1/documents`)).toHaveLength(2));
    await waitFor(() => expect(api.to(`GET ${WS}/trips/trip-1/documents`)).toHaveLength(2));
  });
});

describe('opérations de change', () => {
  it('montre le taux obtenu pendant la saisie et envoie les montants exacts', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/currency-exchanges`]: { status: 201, body: { data: exchange() } },
    });
    const { user } = renderApp('/currency-exchange');

    await user.click((await screen.findAllByRole('button', { name: 'Nouvelle opération' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.type(await within(dialog).findByLabelText('Montant remis'), '25 000');
    await user.type(within(dialog).getByLabelText('Montant reçu'), '100');
    await choose(user, within(dialog).getByLabelText('Devise reçue'), 'cur-EUR');
    expect(await within(dialog).findByText('Taux obtenu : 1 EUR = 250 DA')).toBeInTheDocument();
    expect(await within(dialog).findByText(/Vide : 240 DA/)).toBeInTheDocument();
    // Un voyage annulé n'est pas proposé
    const trips = await choicesOf(user, within(dialog).getByLabelText('Voyage'));
    expect(trips).toContain('Istanbul');
    expect(trips.join()).not.toContain('Ancien');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/currency-exchanges`)[0]?.body).toMatchObject({
      trip_id: null,
      paid_currency_id: 'cur-DZD',
      paid_amount: '25000',
      paid_rate: null,
      received_currency_id: 'cur-EUR',
      received_amount: '100',
      official_rate: null,
    });
  });

  it('affiche le surcoût, le résumé par devise et une opération annulée', async () => {
    fakeApi({
      ...routes(),
      [`GET ${WS}/currency-exchanges`]: {
        body: paginated([
          exchange(),
          exchange({
            id: 'exc-2',
            code: 'EXC-0002',
            cancelled_at: '2026-12-11T10:00:00Z',
            cancelled_by: 'Amina',
            cancel_reason: 'Montant faux',
          }),
        ]),
      },
      [`GET ${WS}/currency-exchanges/summary`]: {
        body: {
          data: [
            {
              currency: 'EUR',
              currency_id: 'cur-EUR',
              operations: 1,
              received_amount: '100.000000',
              amount_dzd: '25000.000000',
              average_rate: '250.00000000',
              cost: { amount: '1000.000000', percent: '4.17' },
              without_official: 0,
            },
          ],
        },
      },
    });
    renderApp('/currency-exchange');

    const summary = await screen.findByRole('region', { name: 'Par devise' });
    await waitFor(() => expect(summary).toHaveTextContent(/\+1\s000 DA \(\+4,17 %\)/));
    expect(screen.getByText('Annulée par Amina : Montant faux')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Annuler l’opération EXC-0001' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /EXC-0002/ })).not.toBeInTheDocument();
  });

  it('annule avec un motif obligatoire ; un refus de l’API est expliqué', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/currency-exchanges`]: { body: paginated([exchange()]) },
      [`POST ${WS}/currency-exchanges/exc-1/cancel`]: apiError(409, 'ALREADY_CANCELLED'),
    });
    const { user } = renderApp('/currency-exchange');
    await user.click(await screen.findByRole('button', { name: 'Annuler l’opération EXC-0001' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler l’opération' }));
    expect(await within(dialog).findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Motif'), 'Doublon');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler l’opération' }));

    expect(await screen.findByText('Cette opération est déjà annulée.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/currency-exchanges/exc-1/cancel`)[0]?.body).toEqual({
      reason: 'Doublon',
    });
  });

  it('demande la valeur d’une devise remise autre que le dinar', async () => {
    fakeApi(routes());
    const { user } = renderApp('/currency-exchange');
    await user.click((await screen.findAllByRole('button', { name: 'Nouvelle opération' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await choose(user, await within(dialog).findByLabelText('Devise remise'), 'cur-EUR');
    await choose(user, within(dialog).getByLabelText('Devise reçue'), 'cur-USD');
    await user.type(within(dialog).getByLabelText('Montant remis'), '150');
    await user.type(within(dialog).getByLabelText('Montant reçu'), '165');
    // 150 x 250 (taux connu) / 165
    expect(
      await within(dialog).findByText('Taux obtenu : 1 USD = 227,2727 DA')
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Valeur de 1 EUR en dinars'), '264');
    expect(await within(dialog).findByText('Taux obtenu : 1 USD = 240 DA')).toBeInTheDocument();
  });

  it('un rôle qui ne gère pas les taux consulte seulement', async () => {
    fakeApi({
      ...routes(['view_trips', 'view_purchases']),
      [`GET ${WS}/currency-exchanges`]: { body: paginated([exchange()]) },
    });
    renderApp('/currency-exchange');
    expect(await screen.findByText('EXC-0001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /opération/i })).not.toBeInTheDocument();
    expect(currency('EUR').code).toBe('EUR');
  });
});
