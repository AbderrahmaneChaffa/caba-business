import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  adminOverview,
  adminPlan,
  adminSubscription,
  adminUser,
  adminWorkspace,
  page,
  platformLog,
  supportAccess,
  systemState,
} from '../../test/adminData';
import { apiError, connectedRoutes, fakeApi, makePlatform, makeUser } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { adminPayment } from '../../test/subscriptionData';
import { choose } from '../../test/choose';

const superAdmin = makeUser({
  name: 'Nora Plateforme',
  is_super_admin: true,
  two_factor_enabled: true,
});
type Routes = Parameters<typeof fakeApi>[0];

/** Un SuperAdmin n'appartient à aucun espace. */
const adminApi = (routes: Routes = {}) =>
  fakeApi({
    'GET /user': { body: { user: superAdmin } },
    'GET /workspaces': { body: { workspaces: [] } },
    'GET /platform': { body: { data: makePlatform() } },
    'GET /admin/overview': { body: { data: adminOverview() } },
    'GET /admin/plans': {
      body: { data: [adminPlan(), adminPlan({ id: 'plan-pro', slug: 'pro', name: 'Pro' })] },
    },
    ...routes,
  });

// Toute l'administration tient dans un fichier chargé à la demande : le lire d'abord, pour ne mesurer que l'écran
beforeAll(() => import('./AdminRoutes'), 60_000);

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('entrée dans l’administration', () => {
  it('refuse un commerçant, sans rien demander à l’API d’administration', async () => {
    const api = fakeApi(connectedRoutes());
    renderApp('/admin');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
    expect(api.requests.filter(({ url }) => url.startsWith('/admin'))).toHaveLength(0);
  });

  it('exige la double authentification avant d’ouvrir quoi que ce soit', async () => {
    const api = adminApi({
      'GET /user': { body: { user: { ...superAdmin, two_factor_enabled: false } } },
    });
    renderApp('/admin/users');
    expect(
      await screen.findByRole('heading', { name: 'Protégez d’abord ce compte' })
    ).toBeInTheDocument();
    expect(api.requests.filter(({ url }) => url.startsWith('/admin'))).toHaveLength(0);
  });

  it.each(['/login', '/dashboard', '/trips'])(
    'mène un SuperAdmin sans espace à l’administration depuis %s',
    async (path) => {
      adminApi();
      renderApp(path);
      expect(await screen.findByRole('heading', { name: 'Vue d’ensemble' })).toBeInTheDocument();
      expect(currentPath()).toBe('/admin');
      const links = within(
        screen.getByRole('navigation', { name: 'Navigation de l’administration' })
      );
      expect(links.queryByRole('link', { name: 'Achats' })).not.toBeInTheDocument();
      expect(links.queryByRole('link', { name: 'Mes espaces de travail' })).not.toBeInTheDocument();
    }
  );
});

describe('vue d’ensemble', () => {
  it('montre les chiffres, ce qui demande attention et les semaines', async () => {
    adminApi();
    renderApp('/admin');
    expect(await screen.findByText('dont 2 acheteurs, 9 actifs en 30 jours, 1 suspendus')).toBeInTheDocument();
    expect(screen.getByText(/^1\s990 DA$/)).toBeInTheDocument();
    expect(screen.getByText(/2\s815 DA attendus par mois/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '3 paiements à vérifier' })).toHaveAttribute(
      'href',
      '/admin/payments?status=in_review'
    );
    expect(
      screen.getByRole('link', { name: '1 connexion refusée en 24 heures' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 envois en échec à relancer' })).toBeInTheDocument();
    expect(screen.queryByText(/erreur de l’application/)).not.toBeInTheDocument();
    const weeks = within(
      screen.getByRole('table', { name: 'Comptes créés par semaine', hidden: true })
    );
    expect(weeks.getAllByRole('row', { hidden: true })).toHaveLength(12);
  });
});

describe('comptes', () => {
  it('suspend un compte avec un motif obligatoire', async () => {
    const api = adminApi({
      'GET /admin/users/user-9': { body: { data: adminUser() } },
      'PUT /admin/users/user-9/status': { body: { data: adminUser({ is_active: false }) } },
    });
    const { user } = renderApp('/admin/users/user-9');
    await user.click(await screen.findByRole('button', { name: 'Suspendre' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Suspendre' }));
    expect(await dialog.findByText('Ce champ est obligatoire.')).toBeInTheDocument();
    expect(api.to('PUT /admin/users/user-9/status')).toHaveLength(0);

    await user.type(dialog.getByLabelText('Motif'), 'Compte partagé');
    await user.click(dialog.getByRole('button', { name: 'Suspendre' }));
    expect(await screen.findByRole('button', { name: 'Réactiver' })).toBeInTheDocument();
    expect(api.to('PUT /admin/users/user-9/status')[0]?.body).toEqual({
      is_active: false,
      reason: 'Compte partagé',
    });
  });

  it('propose seulement ce qui a un sens pour ce compte', async () => {
    adminApi({
      'GET /admin/users/user-9': {
        body: {
          data: adminUser({ email_verified_at: null, sessions: 2, two_factor_enabled: true }),
        },
      },
    });
    renderApp('/admin/users/user-9');
    for (const name of [
      'Renvoyer la confirmation',
      'Fermer les sessions',
      'Retirer la double authentification',
    ])
      expect(await screen.findByRole('button', { name })).toBeInTheDocument();
  });

  it('n’offre aucune action sur un autre SuperAdmin', async () => {
    adminApi({
      'GET /admin/users/user-9': { body: { data: adminUser({ is_super_admin: true }) } },
    });
    renderApp('/admin/users/user-9');
    expect(await screen.findByText(/ne se gère que depuis le serveur/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspendre' })).not.toBeInTheDocument();
  });
});

describe('espaces', () => {
  it('signale une limite atteinte et explique un refus dans la fenêtre', async () => {
    adminApi({
      'GET /admin/workspaces/ws-9': { body: { data: adminWorkspace() } },
      'PUT /admin/workspaces/ws-9/status': apiError(409, 'INVALID_TRANSITION'),
    });
    const { user } = renderApp('/admin/workspaces/ws-9');
    expect(await screen.findByText('20 sur 20')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Suspendre' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Motif'), 'Impayé');
    await user.click(dialog.getByRole('button', { name: 'Suspendre' }));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();
  });

  it('demande l’accès aux données avec un motif, et ne propose de lire qu’après l’accord', async () => {
    let support = [supportAccess({ id: 'old', status: 'refused' })];
    const api = adminApi({
      'GET /admin/workspaces/ws-9': () => ({ body: { data: adminWorkspace({ support }) } }),
      'POST /admin/workspaces/ws-9/support': () => {
        support = [supportAccess(), ...support];
        return { status: 201, body: { data: support[0] } };
      },
    });
    const { user } = renderApp('/admin/workspaces/ws-9');
    await user.click(await screen.findByRole('button', { name: 'Demander l’accès' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Motif'), 'court');
    await user.click(dialog.getByRole('button', { name: 'Envoyer la demande' }));
    expect(await dialog.findByText('Écrivez au moins 10 caractères.')).toBeInTheDocument();
    await user.type(dialog.getByLabelText('Motif'), ' mais précis');
    await user.click(dialog.getByRole('button', { name: 'Envoyer la demande' }));

    expect(await screen.findByRole('button', { name: 'Retirer la demande' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Lire les données' })).not.toBeInTheDocument();
    expect(api.to('POST /admin/workspaces/ws-9/support')[0]?.body).toEqual({
      reason: 'court mais précis',
    });
  });

  it('affiche les données accordées et le délai', async () => {
    adminApi({
      'GET /admin/workspaces/ws-9': { body: { data: adminWorkspace() } },
      'GET /admin/workspaces/ws-9/support': {
        body: {
          data: {
            trips: [{ code: 'V-1', name: 'Istanbul', status: 'completed', date: '2026-11-02' }],
            purchases: [
              { code: 'A-1', status: 'received', date: '2026-11-03', total_dzd: '25000.000000' },
            ],
            expenses: [],
            activity: [],
            expires_at: '2026-12-28T09:00:00Z',
          },
        },
      },
    });
    renderApp('/admin/workspaces/ws-9/support');
    expect(await screen.findByText(/Cette lecture est enregistrée/)).toBeInTheDocument();
    expect(screen.getByText('Istanbul')).toBeInTheDocument();
    expect(screen.getByText(/25 000 DA/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Modifier|Supprimer/ })).not.toBeInTheDocument();
  });

  it('explique l’absence d’accord', async () => {
    adminApi({
      'GET /admin/workspaces/ws-9': { body: { data: adminWorkspace() } },
      'GET /admin/workspaces/ws-9/support': apiError(403, 'SUPPORT_NOT_APPROVED'),
    });
    renderApp('/admin/workspaces/ws-9/support');
    expect(await screen.findByText(/n’a pas ouvert l’accès/)).toBeInTheDocument();
  });
});

describe('abonnements et offres', () => {
  it('change l’offre d’un commerçant', async () => {
    const api = adminApi({
      'GET /admin/subscriptions': { body: page([adminSubscription()]) },
      'PUT /admin/subscriptions/sub-9': { body: { data: adminSubscription() } },
    });
    const { user } = renderApp('/admin/subscriptions?status=trial');
    await user.click(await screen.findByRole('button', { name: /Modifier/ }));
    expect(api.to('GET /admin/subscriptions')[0]?.params).toMatchObject({ status: 'trial' });
    const dialog = within(await screen.findByRole('dialog'));
    // 22:59:59 UTC est le même jour à Alger
    expect(dialog.getByLabelText('Échéance')).toHaveValue('03/01/2027');
    await choose(user, dialog.getByLabelText('Offre'), 'Pro');
    await choose(user, dialog.getByLabelText('Statut'), 'Actif');
    await user.type(dialog.getByLabelText('Motif'), 'Virement reçu');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/subscriptions/sub-9')[0]?.body).toEqual({
        plan_id: 'plan-pro',
        status: 'active',
        billing_cycle: 'monthly',
        ends_at: '2027-01-03',
        reason: 'Virement reçu',
      })
    );
  });

  it('modifie une limite sans toucher au reste', async () => {
    const api = adminApi({ 'PUT /admin/plans/plan-starter': { body: { data: adminPlan() } } });
    const { user } = renderApp('/admin/plans/plan-starter');
    const products = await screen.findByLabelText('Produits');
    await user.clear(products);
    await user.type(products, '600');
    await user.type(screen.getByLabelText('Motif'), 'Demande des commerçants');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/plans/plan-starter')[0]?.body).toEqual({
        name: 'Starter',
        description: null,
        price_monthly: '990',
        price_yearly: '9900',
        trial_days: 14,
        is_active: true,
        limits: { max_users: 3, max_products: 600 },
        features: { trips: true, voice_assistant: false },
        reason: 'Demande des commerçants',
      })
    );
  });
});

describe('paiements', () => {
  const revenue = {
    months: Array.from({ length: 12 }, (_, index) => ({
      month: `2026-${String(index + 1).padStart(2, '0')}`,
      total: index === 11 ? '1990.00' : '0.00',
      payments: index === 11 ? 1 : 0,
    })),
    by_plan: [{ name: 'Pro', total: '1990.00', payments: 1 }],
    total: '1990.00',
    waiting: 1,
  };
  const paymentRoutes = (item = adminPayment()): Routes => ({
    'GET /admin/payments': { body: page([item]) },
    'GET /admin/payments/revenue': { body: { data: revenue } },
    'PUT /admin/payments/pay-1/approve': { body: { data: item } },
    'PUT /admin/payments/pay-1/reject': { body: { data: item } },
  });

  it('accepte un virement après avoir signalé un montant différent', async () => {
    const api = adminApi(paymentRoutes());
    const { user } = renderApp('/admin/payments?status=in_review');
    await user.click(await screen.findByRole('button', { name: 'Vérifier ABO-2027-0001' }));
    expect(api.to('GET /admin/payments')[0]?.params).toMatchObject({ status: 'in_review' });
    const dialog = within(await screen.findByRole('dialog', { name: 'Paiement ABO-2027-0001' }));
    expect(dialog.getByText('Starter vers Pro · Mensuel')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Ouvrir virement.jpg' })).toBeInTheDocument();
    expect(dialog.queryByText(/n’est pas celui attendu/)).not.toBeInTheDocument();

    const received = dialog.getByLabelText('Montant reçu (DA)');
    expect(received).toHaveValue('1990');
    await user.clear(received);
    await user.type(received, '1900,50');
    expect(dialog.getByText(/n’est pas celui attendu/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Accepter' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/payments/pay-1/approve')[0]?.body).toEqual({
        received_amount: '1900.50',
        note: null,
      })
    );
    const amounts = within(screen.getByRole('region', { name: /^Encaissements/ }));
    expect(amounts.getByRole('row', { name: /Pro 1 1\s990 DA/, hidden: true })).toBeInTheDocument();
  });

  it('exige une note pour accepter sans justificatif, et un motif pour refuser', async () => {
    const api = adminApi(
      paymentRoutes(adminPayment({ status: 'awaiting_proof', file_name: null }))
    );
    const { user } = renderApp('/admin/payments');
    await user.click(await screen.findByRole('button', { name: 'Vérifier ABO-2027-0001' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Accepter' }));
    expect(await dialog.findByText(/^Aucun justificatif n’a été envoyé/)).toBeInTheDocument();
    expect(api.to('PUT /admin/payments/pay-1/approve')).toHaveLength(0);

    await user.click(dialog.getByRole('button', { name: 'Refuser' }));
    const refusal = within(
      await screen.findByRole('dialog', { name: 'Refuser le paiement ABO-2027-0001' })
    );
    await user.type(refusal.getByLabelText('Motif'), 'Virement introuvable');
    await user.click(refusal.getByRole('button', { name: 'Refuser' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/payments/pay-1/reject')[0]?.body).toEqual({
        reason: 'Virement introuvable',
      })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('annonces, journal et système', () => {
  it('refuse une annonce qui finit avant de commencer', async () => {
    const api = adminApi({
      'GET /admin/announcements': { body: { data: [] } },
      'POST /admin/announcements': { status: 201, body: { data: {} } },
    });
    const { user } = renderApp('/admin/announcements');
    await user.click((await screen.findAllByRole('button', { name: 'Nouvelle annonce' }))[0]!);
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Titre en français'), 'Maintenance');
    await user.type(dialog.getByLabelText('Message en français'), 'Dimanche');
    await user.type(dialog.getByLabelText('Jusqu’au'), '2020-01-01T10:00');
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(await dialog.findByText('La fin doit suivre le début.')).toBeInTheDocument();

    await user.clear(dialog.getByLabelText('Jusqu’au'));
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to('POST /admin/announcements')[0]?.body).toMatchObject({
      level: 'info',
      title: { fr: 'Maintenance', ar: null, en: null },
      ends_at: null,
    });
  });

  it('traduit les événements et montre seulement ce qui a changé', async () => {
    adminApi({
      'GET /admin/logs': {
        body: page([
          platformLog(),
          platformLog({ id: 'log-2', event: 'evenement_futur', details: null, reason: null }),
        ]),
      },
    });
    renderApp('/admin/logs');
    expect(await screen.findByText('Abonnement modifié')).toBeInTheDocument();
    expect(screen.getByText('evenement_futur')).toBeInTheDocument();
    expect(screen.getByText('plan: starter → pro')).toBeInTheDocument();
    expect(screen.queryByText(/status: trial/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Supprimer|Modifier/ })).not.toBeInTheDocument();
  });

  it('dit quel service est en panne et relance un envoi', async () => {
    const api = adminApi({
      'GET /admin/system': { body: { data: systemState() } },
      'POST /admin/system/failed-jobs/job-1/retry': {
        body: { data: systemState({ failed_jobs: [] }) },
      },
    });
    const { user } = renderApp('/admin/system');
    expect(await screen.findByText('En panne')).toBeInTheDocument();
    expect(screen.getByText(/mode de mise au point est actif/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Relancer' }));
    expect(await screen.findByText('Aucun envoi en échec.')).toBeInTheDocument();
    expect(api.to('POST /admin/system/failed-jobs/job-1/retry')).toHaveLength(1);
  });

  it('signale une sauvegarde en retard et date les précédentes', async () => {
    const backups = {
      success: '2026-12-26T06:00:00+01:00',
      full: '2026-12-26T00:10:00+01:00',
      check: null,
      failure: '2026-12-26T06:30:00+01:00',
      size_kb: 2100,
    };
    adminApi({
      'GET /admin/system': { body: { data: systemState({ problems: ['backup'], backups }) } },
    });
    renderApp('/admin/system');
    const section = within(await screen.findByRole('region', { name: 'Sauvegardes' }));
    expect(section.getByText(/La dernière sauvegarde, ou son essai/)).toBeInTheDocument();
    expect(section.getByText('Dernier essai de restauration').nextSibling).toHaveTextContent(
      'Jamais'
    );
    expect(section.getByText('Dernier échec').nextSibling).toHaveTextContent('26 déc. 2026');
    expect(section.getByText('Taille').nextSibling).toHaveTextContent('3 Mo');
  });

  it('enregistre les réglages publics', async () => {
    const api = adminApi({
      'GET /admin/settings': {
        body: {
          data: {
            ...makePlatform(),
            ai_enabled: true,
            transfer_holder: 'Caba SARL',
            transfer_bank: null,
            transfer_account: null,
            transfer_note: null,
          },
        },
      },
      'PUT /admin/settings': ({ body }) => ({ body: { data: body } }),
    });
    const { user } = renderApp('/admin/settings');
    await user.click(await screen.findByLabelText('Inscriptions ouvertes'));
    await user.click(screen.getByLabelText('Assistant disponible'));
    await user.type(screen.getByLabelText('E-mail du support'), 'aide@example.test');
    await user.type(screen.getByLabelText('Numéro de compte'), '007 99999 0000000000 00');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to('PUT /admin/settings')[0]?.body).toEqual({
        registrations_open: false,
        ai_enabled: false,
        support_email: 'aide@example.test',
        support_phone: null,
        transfer_holder: 'Caba SARL',
        transfer_bank: null,
        transfer_account: '007 99999 0000000000 00',
        transfer_note: null,
      })
    );
  });
});
