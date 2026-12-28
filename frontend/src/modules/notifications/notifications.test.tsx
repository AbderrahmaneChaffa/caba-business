import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Notice, NoticeChoice } from '../../shared/types';
import { internationalPhone } from '../../shared/utils/phone';
import { paginated } from '../../test/catalogData';
import { connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { customer } from '../../test/saleData';

const WS = '/workspaces/ws-1';
const COUNT = `GET ${WS}/notifications/count`;
const LIST = `GET ${WS}/notifications`;

const seen = { read_at: '2026-12-28T09:00:00Z', created_at: '2026-12-28T07:05:00Z' };
const fresh = { read_at: null, created_at: '2026-12-28T07:05:00Z' };
const submitted = {
  expense_id: 'exp-1',
  code: 'EXP-0001',
  amount: '12500.500000',
  currency: 'EUR',
  by: 'Karim',
};
const NOTICES: Notice[] = [
  { id: 'n-1', type: 'expense_submitted', data: submitted, ...fresh },
  {
    id: 'n-2',
    type: 'expense_decided',
    data: { ...submitted, decision: 'rejected', reason: 'Reçu illisible' },
    ...seen,
  },
  {
    id: 'n-3',
    type: 'late_customers',
    data: { count: 4, new: 1, total: '30000.000000', names: ['Lina', 'Nadia'] },
    ...fresh,
  },
  {
    id: 'n-4',
    type: 'late_purchases',
    data: { count: 1, new: 1, names: ['PUR-0001 (Yiwu Trading)'] },
    ...seen,
  },
  {
    id: 'n-5',
    type: 'low_stock',
    data: { count: 5, new: 2, names: ['Bague', 'Montre', 'Sac'] },
    ...seen,
  },
  { id: 'n-6', type: 'member_joined', data: { name: 'Sofia', role: 'staff' }, ...seen },
  { id: 'n-7', type: 'support_requested', data: { reason: 'Coût à vérifier' }, ...seen },
  {
    id: 'n-8',
    type: 'subscription',
    data: { kind: 'payment_approved', plan: 'Pro', date: '2027-01-28T12:00:00Z' },
    ...seen,
  },
];

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('notifications', () => {
  it('compte les non lues dans l’en-tête et dit chaque fait en clair', async () => {
    fakeApi({
      ...connectedRoutes(),
      [COUNT]: { body: { data: { unread: 2 } } },
      [LIST]: { body: { ...paginated(NOTICES), unread: 2 } },
    });
    const { user } = renderApp('/dashboard');
    await user.click(
      await screen.findByRole('link', { name: 'Notifications : 2 notifications non lues' })
    );

    const list = within(await screen.findByRole('list', { name: 'Reçues' }));
    const lines = list.getAllByRole('link').map((link) => ({
      text: link.textContent?.replace(/\s/g, ' '),
      to: link.getAttribute('href'),
    }));
    const expected = [
      ['Karim a saisi une dépense à approuver : EXP-0001, 12 500,50 EUR.', '/expenses/exp-1'],
      [
        'Karim a refusé votre dépense EXP-0001 (12 500,50 EUR). Motif : Reçu illisible',
        '/expenses/exp-1',
      ],
      [
        '4 ventes dont l’échéance est passée, 30 000 DA à encaisser : Lina, Nadia',
        '/customers?tab=receivables',
      ],
      ['1 achat attendu n’est pas encore reçu : PUR-0001 (Yiwu Trading)', '/purchases?status=late'],
      ['5 produits au seuil d’alerte ou en dessous : Bague, Montre, Sac…', '/inventory?state=low'],
      ['Sofia a rejoint votre équipe. Rôle : Employé.', '/team'],
      ['Le support demande à consulter votre espace. Motif : Coût à vérifier', '/settings'],
      ['Paiement validé : offre Pro jusqu’au 28 janvier 2027.', '/subscriptions'],
    ];
    expected.forEach(([text, to], index) => {
      expect(lines[index]?.text).toContain(text);
      expect(lines[index]?.to).toBe(to);
    });
    expect(list.getAllByText('Non lue')).toHaveLength(2);
  });

  it('ouvrir une notification la marque comme lue ; un bouton les marque toutes', async () => {
    let unread = 2;
    const read = () => {
      unread = 0;
      return { status: 204 };
    };
    const api = fakeApi({
      ...connectedRoutes(),
      [COUNT]: () => ({ body: { data: { unread } } }),
      [LIST]: () => ({
        body: {
          ...paginated(NOTICES.map((n) => ({ ...n, read_at: unread ? n.read_at : 'x' }))),
          unread,
        },
      }),
      [`PUT ${WS}/notifications/read`]: read,
      [`PUT ${WS}/notifications/n-6/read`]: read,
      [`PUT ${WS}/notifications/n-1/read`]: { status: 204 },
      [`GET ${WS}/purchases`]: { body: paginated([]) },
    });
    const { user } = renderApp('/notifications');
    await user.click(await screen.findByRole('button', { name: 'Tout marquer comme lu' }));
    await waitFor(() => expect(screen.queryByText('Non lue')).not.toBeInTheDocument());
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/notifications/read`)).toHaveLength(1);

    // Déjà lue : l'ouvrir n'écrit rien
    await user.click(screen.getByRole('link', { name: /a rejoint votre équipe/ }));
    await waitFor(() => expect(currentPath()).toBe('/team'));
    expect(api.to(`PUT ${WS}/notifications/n-6/read`)).toHaveLength(0);
  });

  it('filtre les non lues et le dit quand il n’en reste pas', async () => {
    const api = fakeApi({
      ...connectedRoutes(),
      [LIST]: ({ params }) => ({
        body: { ...paginated(params.unread ? [] : NOTICES.slice(1, 2)), unread: 0 },
      }),
    });
    const { user } = renderApp('/notifications');
    await user.click(await screen.findByLabelText('Non lues seulement'));
    expect(await screen.findByText('Tout est lu')).toBeInTheDocument();
    expect(api.to(LIST).at(-1)?.params).toMatchObject({ unread: 1 });
  });

  it('chacun choisit ses événements et leur canal', async () => {
    const choices: NoticeChoice[] = [
      { event: 'low_stock', app: true, email: false, email_possible: true },
      { event: 'subscription', app: true, email: false, email_possible: false },
    ];
    const api = fakeApi({
      ...connectedRoutes(),
      [`GET ${WS}/notifications/preferences`]: { body: { data: choices } },
      [`PUT ${WS}/notifications/preferences`]: { body: { data: choices } },
    });
    const { user } = renderApp('/notifications?tab=choices');
    await user.click(await screen.findByLabelText('Les produits au seuil d’alerte : E-mail'));
    await user.click(screen.getByLabelText('Les produits au seuil d’alerte : Application'));
    expect(
      screen.queryByLabelText('L’abonnement et ses paiements : E-mail')
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.to(`PUT ${WS}/notifications/preferences`)[0]?.body).toEqual({
        preferences: [
          { event: 'low_stock', app: false, email: true },
          { event: 'subscription', app: true, email: false },
        ],
      })
    );
  });
});

describe('relance d’un client', () => {
  it('ouvre un message prêt à envoyer, dans l’application du commerçant', async () => {
    fakeApi({
      ...connectedRoutes(),
      'GET /workspaces': {
        body: { workspaces: [makeWorkspace({ permissions: ['view_sales'] })] },
      },
      [`GET ${WS}/customers/cus-1`]: {
        body: {
          data: customer({
            name: 'Bazar El Baraka',
            phone: '0550 12 34 56',
            email: null,
            balance: '30000.000000',
          }),
        },
      },
      [`GET ${WS}/sales`]: { body: paginated([]) },
    });
    const { user } = renderApp('/customers/cus-1');
    await user.click(await screen.findByRole('button', { name: 'Relancer Bazar El Baraka' }));
    const link = await screen.findByRole('menuitem', { name: 'Par WhatsApp' });
    const url = new URL(link.getAttribute('href') ?? '');
    expect(url.origin + url.pathname).toBe('https://wa.me/213550123456');
    expect(url.searchParams.get('text')?.replace(/\s/g, ' ')).toBe(
      'Bonjour Bazar El Baraka, sauf erreur de notre part, il reste 30 000 DA à régler sur vos achats chez Atelier Belkacem. Merci de nous dire quand vous pourrez passer.'
    );
    expect(screen.getByRole('menuitem', { name: 'Par SMS' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^sms:0550123456\?&body=Bonjour%20/)
    );
    expect(screen.queryByRole('menuitem', { name: 'Par e-mail' })).not.toBeInTheDocument();
  });

  it.each([
    ['0550 12 34 56', '213550123456'],
    ['+213 550 12 34 56', '213550123456'],
    ['00213550123456', '213550123456'],
    ['550123456', '213550123456'],
    ['+90 532 123 45 67', '905321234567'],
    ['021 23 45 67', '21321234567'],
    ['1234', null],
    ['', null],
  ])('numéro international de « %s »', (phone, expected) => {
    expect(internationalPhone(phone)).toBe(expected);
  });
});
