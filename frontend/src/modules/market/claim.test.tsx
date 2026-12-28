import { screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { claim } from '../../test/adminMarketData';
import { choose } from '../../test/choose';
import { apiError, connectedRoutes, fakeApi } from '../../test/fakeApi';
import { offer } from '../../test/marketData';
import { trackedOrder } from '../../test/orderData';
import { renderApp, resetBrowser } from '../../test/renderApp';
import { marketInfo } from '../../test/storeData';

const ORDER = '/market/orders/CM-7K2M-94QX';
const visitor = (extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /platform': connectedRoutes()['GET /platform'] ?? { body: {} },
    'GET /market': { body: { data: marketInfo() } },
    ...extra,
  });
const delivered = (overrides: Parameters<typeof trackedOrder>[0] = {}) =>
  trackedOrder({ status: 'delivered', can_cancel: false, can_claim: true, ...overrides });

beforeAll(() => import('./MarketRoutes'), 60_000);
beforeEach(resetBrowser);

describe('réclamation de l’acheteur', () => {
  it('explique le problème, lit la réponse, puis dit que c’est réglé', async () => {
    const opened = delivered({ can_claim: false, claim: claim() });
    const api = visitor({
      [`GET ${ORDER}`]: { body: { data: delivered() } },
      [`POST ${ORDER}/claim`]: { body: { data: opened } },
      [`POST ${ORDER}/claim/messages`]: ({ body }) => ({
        body: {
          data: {
            ...opened,
            claim: claim({
              messages: [
                ...claim().messages,
                { author: 'buyer', body: String(body.message), at: '2026-12-27T11:00:00Z' },
              ],
            }),
          },
        },
      }),
      [`POST ${ORDER}/claim/settle`]: {
        body: {
          data: delivered({ claim: claim({ status: 'resolved', closed_by: 'buyer' }) }),
        },
      },
    });
    const { user } = renderApp('/market/orders/CM-7K2M-94QX#cle-secrete');
    await user.click(await screen.findByRole('button', { name: 'Signaler un problème' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/La boutique et Caba Market liront votre message/)).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Envoyer' }));
    expect(await dialog.findAllByText('Ce champ est obligatoire.')).toHaveLength(2);
    expect(api.to(`POST ${ORDER}/claim`)).toHaveLength(0);

    await choose(user, dialog.getByLabelText('Que se passe-t-il ?'), 'damaged');
    await user.type(dialog.getByLabelText('Expliquez le problème'), 'Le verre est fêlé.');
    await user.click(dialog.getByRole('button', { name: 'Envoyer' }));

    const thread = within(await screen.findByRole('list', { name: 'Échange' }));
    expect(thread.getByText('Vous')).toBeVisible();
    expect(thread.getByText('La boutique')).toBeVisible();
    // Une seule réclamation à la fois
    expect(screen.queryByRole('button', { name: 'Signaler un problème' })).toBeNull();
    const [sent] = api.to(`POST ${ORDER}/claim`);
    expect(sent?.body).toEqual({ reason: 'damaged', message: 'Le verre est fêlé.' });
    expect(sent?.orderKey).toBe('cle-secrete');

    await user.type(screen.getByLabelText('Votre réponse'), 'Je passe demain.');
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));
    expect(await thread.findByText('Je passe demain.')).toBeVisible();
    expect(screen.getByLabelText('Votre réponse')).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Mon problème est réglé' }));
    const question = within(screen.getByRole('alertdialog'));
    await user.click(question.getByRole('button', { name: 'Mon problème est réglé' }));
    expect(await screen.findByText('Problème réglé')).toBeVisible();
    expect(screen.queryByLabelText('Votre réponse')).toBeNull();
  });

  it('montre la décision de Caba Market, et le refus quand la réclamation vient d’être close', async () => {
    let order = delivered({ can_claim: false, claim: claim() });
    visitor({
      [`GET ${ORDER}`]: () => ({ body: { data: order } }),
      [`POST ${ORDER}/claim/messages`]: () => {
        order = delivered({
          claim: claim({
            status: 'dismissed',
            closed_by: 'platform',
            decision: 'La garantie est dépassée.',
          }),
        });
        return apiError(409, 'CASE_CLOSED');
      },
    });
    const { user } = renderApp('/market/orders/CM-7K2M-94QX#cle');
    await user.type(await screen.findByLabelText('Votre réponse'), 'Alors ?');
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));
    // La page se relit : la décision remplace le champ de réponse
    expect(await screen.findByText('La garantie est dépassée.')).toBeVisible();
    expect(screen.queryByLabelText('Votre réponse')).toBeNull();
  });

  it('ne propose rien tant que la boutique n’a pas accepté la commande', async () => {
    visitor({ [`GET ${ORDER}`]: { body: { data: trackedOrder() } } });
    renderApp('/market/orders/CM-7K2M-94QX#cle');
    await screen.findByRole('heading', { name: 'Commande CM-7K2M-94QX' });
    expect(screen.queryByRole('button', { name: 'Signaler un problème' })).toBeNull();
  });
});

describe('signalement', () => {
  it('signale une annonce sans compte ; « autre raison » demande des précisions', async () => {
    const api = visitor({
      'GET /market/listings/montre': { body: { data: offer({ slug: 'montre' }) } },
      'POST /market/reports': { status: 204 },
    });
    const { user } = renderApp('/market/p/montre');
    await user.click(await screen.findByRole('button', { name: 'Signaler cette annonce' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('Précisions (facultatif)')).toBeVisible();
    await choose(user, dialog.getByLabelText('Raison'), 'other');
    await user.click(dialog.getByRole('button', { name: 'Envoyer' }));
    expect(await dialog.findByText('Ce champ est obligatoire.')).toBeVisible();

    await choose(user, dialog.getByLabelText('Raison'), 'counterfeit');
    await user.click(dialog.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.to('POST /market/reports').map(({ body }) => body)).toEqual([
      { listing: 'montre', reason: 'counterfeit', message: null },
    ]);
  });
});
