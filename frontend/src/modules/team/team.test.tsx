import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { TeamInvitation, TeamMember, TeamRole } from '../../shared/types';
import { paginated } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { toggle } from './permissions';
import { choicesOf, choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const MANAGE = ['view_users', 'manage_users', 'view_roles', 'manage_roles', 'view_audit_logs'];

const member = (overrides: Partial<TeamMember> = {}): TeamMember => ({
  id: 'member-2',
  user: { id: 'user-2', name: 'Karim Saadi', email: 'karim@example.test', avatar: null },
  role: { id: 'role-staff', name: 'staff' },
  status: 'active',
  joined_at: '2026-12-20T09:00:00Z',
  is_owner: false,
  can_manage: true,
  ...overrides,
});
const owner = member({
  id: 'member-1',
  user: { id: 'user-1', name: 'Amina Belkacem', email: 'amina@example.test', avatar: null },
  role: { id: 'role-owner', name: 'owner' },
  is_owner: true,
  can_manage: false,
});
const role = (overrides: Partial<TeamRole> = {}): TeamRole => ({
  id: 'role-staff',
  name: 'staff',
  description: 'Create and view',
  level: 40,
  is_system: true,
  members_count: 1,
  can_assign: true,
  permissions: ['view_trips', 'view_products', 'edit_products', 'manage_ocr'],
  ...overrides,
});
const ROLES = [
  role({ id: 'role-owner', name: 'owner', can_assign: false, level: 100 }),
  role({ id: 'role-manager', name: 'manager', level: 60 }),
  role(),
  role({
    id: 'role-own',
    name: 'Magasinier',
    description: 'Tient le dépôt',
    is_system: false,
    members_count: 0,
  }),
];
const invitation = (overrides: Partial<TeamInvitation> = {}): TeamInvitation => ({
  id: 'inv-1',
  email: 'nadia@example.test',
  role: { id: 'role-staff', name: 'staff' },
  invited_by: { id: 'user-1', name: 'Amina Belkacem' },
  is_expired: false,
  expires_at: '2027-01-03T09:00:00Z',
  ...overrides,
});

const routes = (
  permissions = [...MANAGE, 'view_trips', 'create_trips', 'view_products', 'edit_products'],
  seats = { used: 3, maximum: 10 as number | null }
): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/members`]: { body: { members: [owner, member()], seats } },
  [`GET ${WS}/invitations`]: { body: { invitations: [invitation()] } },
  [`GET ${WS}/roles`]: { body: { roles: ROLES } },
  [`GET ${WS}/permissions`]: {
    body: {
      permissions: {
        trips: [
          { id: 'p-view-trips', name: 'view_trips' },
          { id: 'p-create-trips', name: 'create_trips' },
          { id: 'p-delete-trips', name: 'delete_trips' },
        ],
        products: [
          { id: 'p-view-products', name: 'view_products' },
          { id: 'p-edit-products', name: 'edit_products' },
        ],
        assistant: [{ id: 'p-manage-ocr', name: 'manage_ocr' }],
      },
    },
  },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('membres', () => {
  it('invite une personne avec un rôle que l’on peut donner', async () => {
    const api = fakeApi({ ...routes(), [`POST ${WS}/invitations`]: { status: 201 } });
    const { user } = renderApp('/team');

    expect(await screen.findByText(/Personnes : 3 sur 10/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inviter une personne' }));
    const dialog = await screen.findByRole('dialog', { name: 'Inviter une personne' });
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer l’invitation' }));
    expect(await within(dialog).findAllByText('Ce champ est obligatoire.')).toHaveLength(2);

    await waitFor(() => expect(within(dialog).getByLabelText('Rôle')).toBeEnabled());
    // Le propriétaire est unique : ce rôle ne se donne pas
    const roles = await choicesOf(user, within(dialog).getByLabelText('Rôle'));
    expect(roles).toContain('Employé');
    expect(roles).not.toContain('Propriétaire');
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), 'samir@example.test');
    await choose(user, within(dialog).getByLabelText('Rôle'), 'Employé');
    expect(within(dialog).getByText(/Ne voit pas les coûts de revient/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer l’invitation' }));

    expect(await screen.findByText('Invitation envoyée à samir@example.test.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/invitations`)[0]?.body).toEqual({
      email: 'samir@example.test',
      role_id: 'role-staff',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explique un refus dans le formulaire, sans le fermer', async () => {
    fakeApi({ ...routes(), [`POST ${WS}/invitations`]: apiError(400, 'ALREADY_MEMBER') });
    const { user } = renderApp('/team');

    await user.click(await screen.findByRole('button', { name: 'Inviter une personne' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), 'karim@example.test');
    await choose(user, within(dialog).getByLabelText('Rôle'), 'Employé');
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer l’invitation' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cette personne fait déjà partie de l’équipe.'
    );
  });

  it('n’invite plus quand toutes les places de l’offre sont prises', async () => {
    fakeApi(routes(undefined, { used: 3, maximum: 3 }));
    renderApp('/team');
    expect(await screen.findByText(/Toutes les places de votre offre/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inviter une personne' })).toBeDisabled();
  });

  it('change le rôle, suspend l’accès et retire un membre', async () => {
    const api = fakeApi({
      ...routes(),
      [`PUT ${WS}/members/member-2`]: {},
      [`DELETE ${WS}/members/member-2`]: {},
    });
    const { user } = renderApp('/team');

    // Le propriétaire, ici soi-même, ne se modifie pas
    await screen.findByRole('button', { name: 'Modifier l’accès de Karim Saadi' });
    expect(
      screen.queryByRole('button', { name: 'Modifier l’accès de Amina Belkacem' })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Modifier l’accès de Karim Saadi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Karim Saadi' });
    await waitFor(() => expect(within(dialog).getByLabelText('Rôle')).toHaveTextContent('Employé'));
    expect(within(dialog).getByLabelText('Rôle')).toHaveAttribute('data-value', 'role-staff');
    await choose(user, within(dialog).getByLabelText('Rôle'), 'Gestionnaire');
    await user.click(within(dialog).getByLabelText('Accès autorisé'));
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`PUT ${WS}/members/member-2`)[0]?.body).toEqual({
      role_id: 'role-manager',
      status: 'inactive',
    });

    await user.click(screen.getByRole('button', { name: 'Retirer Karim Saadi' }));
    const question = await screen.findByRole('alertdialog');
    expect(question).toHaveTextContent('Ce qu’elle a saisi reste, à son nom.');
    await user.click(within(question).getByRole('button', { name: 'Retirer' }));
    expect(
      await screen.findByText('Karim Saadi ne fait plus partie de l’équipe.')
    ).toBeInTheDocument();
    expect(api.to(`DELETE ${WS}/members/member-2`)).toHaveLength(1);
  });

  it('renvoie ou annule une invitation', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/invitations`]: { body: { invitations: [invitation({ is_expired: true })] } },
      [`POST ${WS}/invitations/inv-1/resend`]: {},
      [`DELETE ${WS}/invitations/inv-1`]: {},
    });
    const { user } = renderApp('/team');

    const pending = await screen.findByRole('region', { name: 'Invitations en attente' });
    expect(pending).toHaveTextContent('Expirée');
    await user.click(
      within(pending).getByRole('button', { name: 'Renvoyer l’invitation à nadia@example.test' })
    );
    expect(await screen.findByText('Invitation envoyée à nadia@example.test.')).toBeInTheDocument();

    await user.click(
      within(pending).getByRole('button', { name: 'Annuler l’invitation de nadia@example.test' })
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' })
    );
    expect(await screen.findByText('Invitation annulée.')).toBeInTheDocument();
    expect(api.to(`DELETE ${WS}/invitations/inv-1`)).toHaveLength(1);
  });

  it('montre seulement les membres à qui ne gère pas l’équipe', async () => {
    const api = fakeApi(routes(['view_users']));
    renderApp('/team');
    expect(await screen.findByText('Karim Saadi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Inviter une personne' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/invitations`)).toHaveLength(0);
  });
});

describe('rôles', () => {
  it('accompagne chaque droit de celui de consulter', () => {
    expect(toggle([], 'edit_trips')).toEqual(['view_trips', 'edit_trips']);
    expect(toggle(['view_trips', 'edit_trips', 'view_users'], 'view_trips')).toEqual([
      'view_users',
    ]);
    expect(toggle([], 'manage_units')).toEqual(['manage_units']);
    expect(toggle([], 'manage_users')).toEqual(['view_users', 'manage_users']);
    // Un prix conseillé ou un bénéfice laisse deviner le coût : les deux droits vont ensemble
    expect(toggle([], 'manage_profitability')).toEqual([
      'manage_landed_costs',
      'manage_profitability',
    ]);
  });

  it('crée un rôle à partir d’un autre, avec ses seuls droits visibles', async () => {
    const api = fakeApi({ ...routes(), [`POST ${WS}/roles`]: { status: 201 } });
    const { user } = renderApp('/team?tab=roles');

    await user.click(
      await screen.findByRole('button', { name: 'Créer un rôle à partir de Gestionnaire' })
    );
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByLabelText('Voir les produits')).toBeChecked();
    // Un droit que l'on n'a pas soi-même n'est pas proposé
    expect(within(dialog).queryByLabelText('Supprimer des voyages')).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Nom'), 'Acheteur');
    await user.click(within(dialog).getByLabelText('Créer des voyages'));
    await user.click(within(dialog).getByLabelText('Voir les produits'));
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.to(`POST ${WS}/roles`)[0]?.body).toEqual({
      name: 'Acheteur',
      description: null,
      permissions: ['p-view-trips', 'p-create-trips'],
    });
  });

  it('garde, en modifiant un rôle, les droits que l’écran ne montre pas encore', async () => {
    const api = fakeApi({ ...routes(), [`PUT ${WS}/roles/role-own`]: {} });
    const { user } = renderApp('/team?tab=roles');

    await user.click(await screen.findByRole('button', { name: 'Modifier Magasinier' }));
    const dialog = await screen.findByRole('dialog', { name: 'Magasinier' });
    await user.click(
      await within(dialog).findByLabelText('Modifier les produits et leurs catégories')
    );
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/roles/role-own`)).toHaveLength(1));
    expect(api.to(`PUT ${WS}/roles/role-own`)[0]?.body.permissions).toEqual([
      'p-view-trips',
      'p-view-products',
      'p-manage-ocr',
    ]);
  });

  it('ne laisse pas modifier un rôle commun et explique un rôle encore attribué', async () => {
    fakeApi({ ...routes(), [`DELETE ${WS}/roles/role-own`]: apiError(400, 'ROLE_IN_USE') });
    const { user } = renderApp('/team?tab=roles');

    await user.click(await screen.findByRole('button', { name: 'Supprimer Magasinier' }));
    expect(screen.queryByRole('button', { name: 'Modifier Employé' })).not.toBeInTheDocument();
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })
    );
    expect(await screen.findByText(/Ce rôle est encore attribué/)).toBeInTheDocument();
  });
});

describe('journal', () => {
  it('dit qui a fait quoi, et se filtre par membre', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/activity`]: {
        body: paginated([
          {
            id: 'log-1',
            type: 'trip',
            event: 'created',
            label: 'TRIP-0001',
            user: { id: 'user-2', name: 'Karim Saadi' },
            at: '2026-12-26T14:05:00Z',
          },
          {
            id: 'log-2',
            type: 'supplier',
            event: 'deleted',
            label: null,
            user: null,
            at: '2026-12-25T10:00:00Z',
          },
        ]),
      },
    });
    const { user } = renderApp('/team?tab=activity');

    const list = await screen.findByRole('list', { name: 'Journal' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent(/CréationVoyage TRIP-0001Karim Saadi, 26 déc. 2026/);
    expect(second).toHaveTextContent(/SuppressionFournisseurCaba Business/);

    await choose(user, await screen.findByLabelText('Membre'), 'Karim Saadi');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/activity`).at(-1)?.params).toEqual({ page: 1, user_id: 'user-2' })
    );
  });
});

describe('paramètres', () => {
  const details = {
    id: 'ws-1',
    name: 'Atelier Belkacem',
    description: null,
    default_currency: 'DZD',
    default_locale: 'fr',
    timezone: 'Africa/Algiers',
    owner: null,
  };

  it('enregistre les réglages et relit le nom de l’espace', async () => {
    let name = 'Atelier Belkacem';
    const api = fakeApi({
      ...routes(['manage_workspace']),
      'GET /workspaces': () => ({
        body: { workspaces: [makeWorkspace({ name, permissions: ['manage_workspace'] })] },
      }),
      [`GET ${WS}`]: { body: { workspace: details } },
      [`PUT ${WS}`]: ({ body }) => {
        name = body.name as string;
        return {};
      },
    });
    const { user } = renderApp('/settings');

    const field = await screen.findByLabelText('Nom de l’espace');
    expect(screen.getByLabelText('Fuseau horaire')).toHaveAttribute('data-value', 'Africa/Algiers');
    expect(screen.getByLabelText('Devise des totaux')).toBeDisabled();
    await user.clear(field);
    await user.type(field, 'Belkacem Import');
    await choose(user, screen.getByLabelText('Langue des invitations'), 'العربية');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(within(screen.getByRole('banner')).getByText('Belkacem Import')).toBeInTheDocument()
    );
    expect(api.to(`PUT ${WS}`)[0]?.body).toEqual({
      name: 'Belkacem Import',
      description: null,
      default_locale: 'ar',
      timezone: 'Africa/Algiers',
    });
  });

  it('refuse la page à qui ne peut pas modifier l’espace', async () => {
    fakeApi(routes(['view_users']));
    renderApp('/settings');
    expect(
      await screen.findByText('Votre rôle ne donne pas accès à cette page.')
    ).toBeInTheDocument();
  });
});
