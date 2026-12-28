import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { paginated } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { currentPath, openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { customer, sale } from '../../test/saleData';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const routes = (
  permissions = ['view_sales', 'create_sales', 'manage_customers']
): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/customers`]: {
    body: {
      ...paginated([
        customer(),
        customer({
          id: 'cus-2',
          code: 'CLI-0002',
          name: 'Samir',
          balance: '-400.000000',
          last_sale_date: null,
        }),
        customer({ id: 'cus-3', code: 'CLI-0003', name: 'Nadia', balance: '0.000000' }),
      ]),
      totals: { owing: 1, balance: '30000.000000' },
    },
  },
  [`GET ${WS}/customers/cus-1`]: { body: { data: customer() } },
  [`GET ${WS}/sales`]: { body: paginated([sale()]) },
});

beforeEach(() => {
  resetBrowser();
  openSession();
});

describe('clients', () => {
  it('montre qui doit de l’argent, à qui il faut en rendre, et les classe', async () => {
    const api = fakeApi(routes());
    const { user } = renderApp('/customers');

    const row = (name: string) => screen.getByRole('link', { name }).closest('tr');
    expect(await screen.findByRole('link', { name: 'Bazar El Baraka' })).toBeInTheDocument();
    expect(row('Bazar El Baraka')).toHaveTextContent('30 000 DA');
    expect(row('Samir')).toHaveTextContent('À lui rendre400 DA');
    expect(row('Nadia')).toHaveTextContent('Rien à payer');
    expect(screen.getByText('Total à encaisser').parentElement).toHaveTextContent('30 000 DA');

    await choose(user, screen.getByLabelText('Solde'), '1');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/customers`).at(-1)?.params).toMatchObject({
        owing: '1',
        sort: '-balance',
      })
    );
  });

  it('ajoute un client avec un plafond de crédit et ouvre sa fiche', async () => {
    const api = fakeApi({
      ...routes(),
      [`POST ${WS}/customers`]: { body: { data: customer() } },
    });
    const { user } = renderApp('/customers');
    await user.click(await screen.findByRole('button', { name: 'Nouveau client' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nouveau client' });
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    expect(within(dialog).getByLabelText('Nom')).toBeInvalid();

    await user.type(within(dialog).getByLabelText('Nom'), 'Bazar El Baraka');
    await user.type(within(dialog).getByLabelText('Plafond de crédit'), '50 000');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(currentPath()).toBe('/customers/cus-1'));
    expect(api.to(`POST ${WS}/customers`)[0]?.body).toMatchObject({
      name: 'Bazar El Baraka',
      credit_limit: '50000',
      code: null,
      email: null,
    });
  });

  it('la fiche réunit solde, coordonnées et ventes', async () => {
    const api = fakeApi({
      ...routes(),
      [`DELETE ${WS}/customers/cus-1`]: apiError(409, 'IN_USE'),
    });
    const { user } = renderApp('/customers/cus-1');
    expect(await screen.findByText('Total acheté')).toBeInTheDocument();
    expect(screen.getByText('Total acheté').parentElement).toHaveTextContent('90 000 DA');
    expect(screen.getByRole('link', { name: '0550 12 34 56' })).toHaveAttribute(
      'href',
      'tel:0550123456'
    );
    const sales = screen.getByRole('region', { name: 'Ventes' });
    expect(await within(sales).findByRole('link', { name: 'VTE-0001' })).toHaveAttribute(
      'href',
      '/sales/sale-1'
    );
    expect(within(sales).getByRole('link', { name: 'Nouvelle vente' })).toHaveAttribute(
      'href',
      '/sales/new?customer_id=cus-1'
    );
    expect(api.to(`GET ${WS}/sales`)[0]?.params).toMatchObject({ customer_id: 'cus-1' });

    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })
    );
    expect(await screen.findByText(/est déjà utilisé/)).toBeInTheDocument();
    expect(currentPath()).toBe('/customers/cus-1');
  });

  it('se consulte sans se modifier quand le rôle ne gère pas les clients', async () => {
    fakeApi(routes(['view_sales']));
    renderApp('/customers/cus-1');
    expect(await screen.findByRole('heading', { name: 'Bazar El Baraka' })).toBeInTheDocument();
    for (const name of ['Modifier', 'Archiver', 'Supprimer'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nouvelle vente' })).not.toBeInTheDocument();
  });
});
