import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { SubscriptionState, WorkspaceSummary } from '../../shared/types';
import { page } from '../../test/adminData';
import {
  apiError,
  connectedRoutes,
  fakeApi,
  makePlatform,
  makeWorkspace,
} from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import {
  freePlan,
  payment,
  proPlan,
  starterPlan,
  subscriptionState,
} from '../../test/subscriptionData';
import { planChange } from './planChange';

const WS = '/workspaces/ws-1';
const OWNER = ['view_subscription', 'manage_subscription'];
type Routes = Parameters<typeof fakeApi>[0];

const open = (
  state: SubscriptionState | (() => SubscriptionState),
  { workspace = {}, routes = {} }: { workspace?: Partial<WorkspaceSummary>; routes?: Routes } = {}
) =>
  fakeApi({
    ...connectedRoutes(),
    'GET /workspaces': {
      body: { workspaces: [makeWorkspace({ permissions: OWNER, ...workspace })] },
    },
    'GET /platform': { body: { data: makePlatform({ support_email: 'aide@example.test' }) } },
    [`GET ${WS}/subscription`]: () => ({
      body: { data: typeof state === 'function' ? state() : state },
    }),
    [`GET ${WS}/payments`]: { body: page([]) },
    ...routes,
  });

const card = async (name: string) =>
  within((await screen.findByRole('heading', { name, level: 3 })).closest('li')!);

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('choisir et payer', () => {
  it('passe de l’essai à Pro : montant annoncé, virement, justificatif', async () => {
    let current = subscriptionState();
    const api = open(() => current, {
      routes: {
        [`POST ${WS}/subscription/upgrade`]: () => {
          current = subscriptionState({ payment: payment() });
          return { status: 201, body: { data: payment() } };
        },
        [`POST ${WS}/payments/pay-1/proof`]: () => {
          current = subscriptionState({
            payment: payment({ status: 'in_review', file_name: 'virement.png' }),
          });
          return { status: 201, body: { data: {} } };
        },
      },
    });
    const { user } = renderApp('/subscriptions');
    expect(
      await screen.findByText(/^Essai gratuit jusqu’au .* \(encore 10 jours\)\.$/)
    ).toBeVisible();
    expect(screen.getByRole('meter', { name: 'Voyages' })).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText(/^Limite atteinte/)).toBeInTheDocument();
    // Une fonction que personne n'a développée n'est pas annoncée
    expect(screen.queryByText(/API/)).not.toBeInTheDocument();

    await user.click((await card('Pro')).getByRole('button', { name: 'Choisir Pro' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Offre Pro' }));
    expect(dialog.getByText('À payer').nextElementSibling).toHaveTextContent(/^1\s990 DA$/);
    expect(dialog.getByText(/dès que votre virement est vérifié/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Préparer le paiement' }));
    // Aucun montant ne part du navigateur
    await waitFor(() =>
      expect(api.to(`POST ${WS}/subscription/upgrade`)[0]?.body).toEqual({
        plan_id: 'plan-pro',
        billing_cycle: 'monthly',
      })
    );

    const section = within(await screen.findByRole('region', { name: 'Paiement de l’offre Pro' }));
    expect(section.getByText('007 99999 0000000000 00')).toBeInTheDocument();
    expect(section.getByText('ABO-2027-0001')).toBeInTheDocument();
    await user.click(section.getByRole('button', { name: 'Envoyer le justificatif' }));
    expect(await section.findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/payments/pay-1/proof`)).toHaveLength(0);

    const file = new File(['image'], 'virement.png', { type: 'image/png' });
    await user.upload(section.getByLabelText('Justificatif du virement'), file);
    await user.type(section.getByLabelText(/^Référence du virement/), 'VIR-77');
    await user.click(section.getByRole('button', { name: 'Envoyer le justificatif' }));
    expect(await screen.findByText(/^Justificatif reçu/)).toBeInTheDocument();
    expect(api.to(`POST ${WS}/payments/pay-1/proof`)[0]?.body).toEqual({
      file,
      reference: 'VIR-77',
    });
    expect(screen.queryByText('007 99999 0000000000 00')).not.toBeInTheDocument();
  });

  it('ne demande rien de virer tant que le compte à créditer n’est pas indiqué', async () => {
    open(subscriptionState({ payment: payment(), transfer: null }));
    renderApp('/subscriptions');
    expect(await screen.findByText(/N’envoyez rien pour le moment/)).toBeInTheDocument();
    expect(screen.getAllByText('aide@example.test').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Justificatif du virement')).not.toBeInTheDocument();
  });

  it('montre pourquoi un justificatif est refusé et permet de le remplacer ou d’annuler', async () => {
    const api = open(
      subscriptionState({
        payment: payment({ status: 'rejected', rejection_reason: 'Montant illisible' }),
      }),
      { routes: { [`DELETE ${WS}/payments/pay-1`]: { status: 204 } } }
    );
    const { user } = renderApp('/subscriptions');
    expect(await screen.findByText('Montant illisible')).toBeInTheDocument();
    expect(screen.getByLabelText('Justificatif du virement')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Annuler ce paiement' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Annuler ce paiement' }));
    await waitFor(() => expect(api.to(`DELETE ${WS}/payments/pay-1`)).toHaveLength(1));
  });

  it('annonce une offre moins chère pour la fin de la période payée', async () => {
    const api = open(
      subscriptionState({
        status: 'active',
        plan: proPlan,
        amount: '1990.000000',
        ends_at: '2099-01-31T09:00:00Z',
        paid_until: '2099-01-31T09:00:00Z',
      }),
      {
        routes: {
          [`POST ${WS}/subscription/downgrade`]: apiError(400, 'PLAN_TOO_SMALL', {
            used: 5,
            maximum: 3,
          }),
        },
      }
    );
    const { user } = renderApp('/subscriptions');
    expect(await screen.findByText('Payée jusqu’au 31 janvier 2099.')).toBeInTheDocument();
    expect((await card('Pro')).getByText('Votre offre')).toBeInTheDocument();
    await user.click(
      (await card('Starter')).getByRole('button', { name: 'Choisir pour la suite Starter' })
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/jusqu’au 31 janvier 2099.*une fois payée/)).toBeInTheDocument();
    expect(dialog.getByText(/^Rien n’est supprimé/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Confirmer' }));
    expect(
      await screen.findByText('Votre équipe est trop nombreuse pour cette offre.')
    ).toBeInTheDocument();
    expect(api.to(`POST ${WS}/subscription/downgrade`)).toHaveLength(1);
    // Le refus laisse le choix ouvert
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('ce que l’accès permet', () => {
  it('prévient sur chaque page qu’un espace non payé est en lecture seule', async () => {
    open(subscriptionState(), {
      workspace: {
        access: 'read_only',
        status: 'active',
        permissions: ['view_suppliers', ...OWNER],
      },
      routes: { [`GET ${WS}/suppliers`]: { body: page([]) } },
    });
    renderApp('/suppliers');
    expect(await screen.findByText(/^L’abonnement n’est plus payé/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir l’abonnement' })).toHaveAttribute(
      'href',
      '/subscriptions'
    );
    expect(screen.queryByRole('link', { name: 'Nouveau fournisseur' })).not.toBeInTheDocument();
  });

  it('montre l’abonnement à un gestionnaire sans lui donner de bouton pour payer', async () => {
    open(subscriptionState({ payment: payment() }), {
      workspace: { permissions: ['view_subscription'], role: 'manager', is_owner: false },
    });
    renderApp('/subscriptions');
    expect(await screen.findByText(/^Seul le propriétaire/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Choisir/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Annuler/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Justificatif du virement')).not.toBeInTheDocument();
  });

  it('ferme la page à un employé, sans rien demander à l’API', async () => {
    const api = open(subscriptionState(), {
      workspace: { permissions: ['view_trips'], role: 'staff', is_owner: false },
    });
    renderApp('/subscriptions');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Abonnement' })).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/subscription`)).toHaveLength(0);
  });

  it('explique qu’une offre ne comprend pas les opérations de change', async () => {
    open(subscriptionState(), {
      workspace: { features: [], permissions: ['manage_exchange_rates', ...OWNER] },
      routes: {
        [`GET ${WS}/currency-exchanges`]: { body: page([]) },
        [`GET ${WS}/currencies`]: { body: { data: [] } },
        [`GET ${WS}/trips`]: { body: page([]) },
      },
    });
    renderApp('/currency-exchange');
    expect(
      await screen.findByText(/^Votre offre ne comprend pas les opérations de change/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nouvelle opération' })).not.toBeInTheDocument();
  });
});

describe('effet d’un choix d’offre', () => {
  const active = subscriptionState({ status: 'active', plan: proPlan });
  it.each([
    ['essai vers la même offre', subscriptionState(), starterPlan, 'monthly', 'pay'],
    ['essai vers la gratuite', subscriptionState(), freePlan, 'monthly', 'free_later'],
    ['payée, la même', active, proPlan, 'monthly', 'current'],
    ['payée, la même à l’année', active, proPlan, 'yearly', 'later'],
    ['payée vers moins cher', active, starterPlan, 'monthly', 'later'],
    ['payée vers plus cher', subscriptionState({ status: 'active' }), proPlan, 'monthly', 'pay'],
    [
      'essai fini vers la gratuite',
      subscriptionState({ status: 'expired' }),
      freePlan,
      'monthly',
      'free_now',
    ],
    ['impayée, la même', subscriptionState({ status: 'past_due' }), starterPlan, 'monthly', 'pay'],
    [
      'déjà prévue',
      subscriptionState({
        status: 'active',
        plan: proPlan,
        next: { plan: starterPlan, billing_cycle: 'monthly', starts_at: '2099-01-01', paid: false },
      }),
      starterPlan,
      'monthly',
      'planned',
    ],
  ] as const)('%s', (_, state, plan, cycle, expected) => {
    expect(planChange(state, plan, cycle)).toBe(expected);
  });
});
