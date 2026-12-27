import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { supportAccess } from '../../test/adminData';
import { connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import type { SupportAccess } from '../../shared/types';

const announcement = {
  id: 'annonce-1',
  level: 'warning',
  title: 'Maintenance',
  body: 'Dimanche à 2 h',
  version: 1,
};
const ownerRoutes = (accesses: SupportAccess[]) => ({
  ...connectedRoutes(),
  'GET /workspaces': {
    body: { workspaces: [makeWorkspace({ permissions: ['manage_workspace'] })] },
  },
  'GET /workspaces/ws-1': {
    body: {
      workspace: {
        id: 'ws-1',
        name: 'Atelier Belkacem',
        description: null,
        default_currency: 'DZD',
        default_locale: 'fr',
        timezone: 'Africa/Algiers',
        owner: null,
      },
    },
  },
  'GET /workspaces/ws-1/support-accesses': { body: { data: accesses } },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('annonces', () => {
  it('reste masquée une fois fermée, et revient si elle est corrigée', async () => {
    let version = 1;
    fakeApi({
      ...connectedRoutes(),
      'GET /announcements': () => ({ body: { data: [{ ...announcement, version }] } }),
    });
    const first = renderApp('/dashboard');
    const region = within(await screen.findByRole('region', { name: 'Annonces' }));
    expect(region.getByText('Dimanche à 2 h')).toBeInTheDocument();
    await first.user.click(region.getByRole('button', { name: 'Masquer cette annonce' }));
    expect(screen.queryByRole('region', { name: 'Annonces' })).not.toBeInTheDocument();
    first.unmount();

    const second = renderApp('/dashboard');
    await screen.findByRole('heading', { name: /Bonjour/ });
    expect(screen.queryByText('Maintenance')).not.toBeInTheDocument();
    second.unmount();

    version = 2;
    const { queryClient } = await import('../../services/api');
    queryClient.removeQueries({ queryKey: ['platform'] });
    renderApp('/dashboard');
    expect(await screen.findByText('Maintenance')).toBeInTheDocument();
  });
});

describe('accès du support', () => {
  it('prévient le propriétaire, qui accorde puis arrête l’accès', async () => {
    const api = fakeApi({
      ...ownerRoutes([supportAccess()]),
      'PUT /workspaces/ws-1/support-accesses/support-1': ({ body }) => ({
        body: {
          data: [
            supportAccess({
              status: body.status as SupportAccess['status'],
              expires_at: '2026-12-28T09:00:00Z',
            }),
          ],
        },
      }),
    });
    const { user } = renderApp('/dashboard');
    await user.click(await screen.findByRole('link', { name: 'Répondre' }));
    const section = within(await screen.findByRole('region', { name: 'Accès du support' }));
    expect(await section.findByText('Le coût affiché semble faux')).toBeInTheDocument();
    await user.click(section.getByRole('button', { name: 'Autoriser 24 heures' }));
    await user.click(await section.findByRole('button', { name: 'Arrêter l’accès' }));
    expect(await section.findByText('Aucune demande pour l’instant.')).toBeInTheDocument();
    expect(
      api.to('PUT /workspaces/ws-1/support-accesses/support-1').map(({ body }) => body.status)
    ).toEqual(['approved', 'closed']);
  });

  it('ne parle de rien à un membre qui ne peut pas décider', async () => {
    const api = fakeApi(connectedRoutes());
    renderApp('/dashboard');
    await screen.findByRole('heading', { name: /Bonjour/ });
    await waitFor(() => expect(api.to('GET /announcements')).toHaveLength(1));
    expect(api.requests.some(({ url }) => url.includes('support-accesses'))).toBe(false);
  });
});
