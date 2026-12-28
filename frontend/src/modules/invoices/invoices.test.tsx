import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paginated } from '../../test/catalogData';
import { apiError, connectedRoutes, fakeApi, makeWorkspace } from '../../test/fakeApi';
import { openSession, renderApp, resetBrowser } from '../../test/renderApp';
import { invoice, invoiceSettings, sale, saleReturn } from '../../test/saleData';
import { choose } from '../../test/choose';

const WS = '/workspaces/ws-1';
const ref = { id: 'inv-1', number: 'FAC-2026-0001', invoice_date: '2026-12-21', sent_at: null };

const routes = (
  permissions = ['view_sales', 'manage_invoices']
): Parameters<typeof fakeApi>[0] => ({
  ...connectedRoutes(),
  'GET /workspaces': { body: { workspaces: [makeWorkspace({ permissions })] } },
  [`GET ${WS}/invoice-settings`]: { body: { data: invoiceSettings() } },
  [`GET ${WS}/sales/sale-1`]: { body: { data: sale() } },
  [`GET ${WS}/invoices/inv-1/pdf`]: { body: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) },
});

/** Onglets ouverts par l'application, dans l'ordre. */
let opened: string[];

beforeEach(() => {
  resetBrowser();
  openSession();
  opened = [];
  URL.createObjectURL = vi.fn(() => 'blob:pdf');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    opened.push(this.href);
  });
});

describe('facture d’une vente', () => {
  it('se fait une fois, avec sa date et sa langue, puis s’ouvre en PDF', async () => {
    let invoiced = false;
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: () => ({
        body: { data: sale({ invoice: invoiced ? ref : null }) },
      }),
      [`POST ${WS}/invoices`]: () => {
        invoiced = true;
        return { status: 201, body: { data: invoice() } };
      },
    });
    const { user } = renderApp('/sales/sale-1');

    await user.click(await screen.findByRole('button', { name: 'Faire la facture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Faire la facture' });
    // Rien n'est encore rempli dans les paramètres : prévenir avant, car une facture est figée
    expect(await within(dialog).findByText(/ne sont pas encore remplis/)).toBeInTheDocument();
    // Une facture ne se date pas d'avant la vente
    await user.clear(within(dialog).getByLabelText('Date de la facture'));
    await user.type(within(dialog).getByLabelText('Date de la facture'), '28/12/2026');
    await user.click(
      within(dialog).getByRole('button', { name: 'Ouvrir le calendrier : Date de la facture' })
    );
    expect(await screen.findByRole('button', { name: /19 décembre 2026/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /20 décembre 2026/ })).toBeEnabled();
    await user.keyboard('{Escape}');
    await choose(user, within(dialog).getByLabelText('Langue de la facture'), 'العربية');
    await user.click(within(dialog).getByRole('button', { name: 'Faire la facture' }));

    expect(await screen.findByText('FAC-2026-0001 est prête.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/invoices`)[0]?.body).toMatchObject({
      sale_id: 'sale-1',
      language: 'ar',
    });
    expect(screen.queryByRole('button', { name: 'Faire la facture' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ouvrir le PDF FAC-2026-0001' }));
    await waitFor(() => expect(opened).toEqual(['blob:pdf']));
  });

  it('montre l’erreur de date sous le champ, sans fermer', async () => {
    fakeApi({
      ...routes(),
      [`POST ${WS}/invoices`]: {
        status: 422,
        body: { errors: { invoice_date: ['Au plus tôt le 23/12/2026.'] } },
      },
    });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Faire la facture' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Faire la facture' }));
    expect(await within(dialog).findByText('Au plus tôt le 23/12/2026.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Date de la facture')).toBeInvalid();
  });

  it('s’envoie à l’adresse du client et s’annule avec une raison', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: { body: { data: sale({ invoice: ref }) } },
      [`POST ${WS}/invoices/inv-1/send`]: { body: { data: invoice() } },
      [`POST ${WS}/invoices/inv-1/cancel`]: apiError(409, 'HAS_CREDIT_NOTES'),
    });
    const { user } = renderApp('/sales/sale-1');

    await user.click(await screen.findByRole('button', { name: 'Envoyer FAC-2026-0001' }));
    let dialog = await screen.findByRole('dialog', { name: 'Envoyer FAC-2026-0001 par e-mail' });
    expect(within(dialog).getByLabelText('Adresse e-mail du client')).toHaveValue(
      'achats@baraka.test'
    );
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer' }));
    expect(await screen.findByText('Envoi en cours vers achats@baraka.test.')).toBeInTheDocument();
    expect(api.to(`POST ${WS}/invoices/inv-1/send`)[0]?.body).toEqual({
      email: 'achats@baraka.test',
    });

    await user.click(screen.getByRole('button', { name: 'Annuler FAC-2026-0001' }));
    dialog = await screen.findByRole('dialog', { name: 'Annuler FAC-2026-0001' });
    await user.type(within(dialog).getByRole('textbox'), 'Mauvais client');
    await user.click(within(dialog).getByRole('button', { name: 'Annuler la facture' }));
    expect(
      await screen.findByText('Cette facture a un avoir. Annulez-le d’abord.')
    ).toBeInTheDocument();
    expect(screen.queryByText('FAC-2026-0001 est annulée.')).not.toBeInTheDocument();
  });

  it('propose un avoir pour un retour, seulement si la vente est facturée', async () => {
    let current = sale({ returns: [saleReturn()] });
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: () => ({ body: { data: current } }),
      [`POST ${WS}/invoices`]: () => {
        const credit_note = { ...ref, id: 'av-1', number: 'AV-2026-0001' };
        current = sale({ invoice: ref, returns: [saleReturn({ credit_note })] });
        return { status: 201, body: { data: invoice({ number: 'AV-2026-0001' }) } };
      },
    });
    const first = renderApp('/sales/sale-1');
    expect(await screen.findByText(/RET-0001/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Faire l’avoir/ })).not.toBeInTheDocument();
    first.unmount();
    resetBrowser();
    openSession();

    current = sale({ invoice: ref, returns: [saleReturn()] });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Faire l’avoir RET-0001' }));
    const dialog = await screen.findByRole('dialog', { name: 'Faire l’avoir' });
    await user.click(within(dialog).getByRole('button', { name: 'Faire l’avoir' }));
    expect(
      await screen.findByRole('button', { name: 'Ouvrir le PDF AV-2026-0001' })
    ).toBeInTheDocument();
    const body = api.to(`POST ${WS}/invoices`)[0]?.body;
    expect(body).toMatchObject({ sale_return_id: 'ret-1' });
    // La langue de la facture d'origine : le serveur la connaît
    expect(body).not.toHaveProperty('language');
    expect(body).not.toHaveProperty('sale_id');
  });

  it('laisse consulter sans modifier à un rôle qui voit les ventes', async () => {
    const api = fakeApi({
      ...routes(['view_sales']),
      [`GET ${WS}/sales/sale-1`]: {
        body: { data: sale({ invoice: ref, returns: [saleReturn()] }) },
      },
    });
    renderApp('/sales/sale-1');
    expect(
      await screen.findByRole('button', { name: 'Ouvrir le PDF FAC-2026-0001' })
    ).toBeInTheDocument();
    for (const name of [/Envoyer/, /Annuler/, /Faire l’avoir/])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(api.to(`GET ${WS}/invoice-settings`)).toHaveLength(0);
  });

  it('imprime un devis tant que la vente est en brouillon', async () => {
    const api = fakeApi({
      ...routes(),
      [`GET ${WS}/sales/sale-1`]: {
        body: { data: sale({ status: 'draft', payment_status: null }) },
      },
      [`GET ${WS}/sales/sale-1/documents/quote`]: { body: new Blob(['%PDF-1.7']) },
    });
    const { user } = renderApp('/sales/sale-1');
    await user.click(await screen.findByRole('button', { name: 'Devis (PDF)' }));
    await waitFor(() => expect(opened).toHaveLength(1));
    expect(api.to(`GET ${WS}/sales/sale-1/documents/quote`)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Faire la facture' })).not.toBeInTheDocument();
  });
});

describe('liste des factures', () => {
  it('distingue factures, avoirs et annulations, et se filtre', async () => {
    const api = fakeApi({
      ...routes(['view_sales']),
      [`GET ${WS}/invoices`]: {
        body: {
          ...paginated([
            invoice(),
            invoice({
              id: 'av-1',
              number: 'AV-2026-0001',
              kind: 'credit_note',
              total_amount: '400.000000',
              original: { id: 'inv-1', number: 'FAC-2026-0001' },
            }),
            invoice({ id: 'inv-2', number: 'FAC-2026-0002', status: 'cancelled', customer: null }),
          ]),
          totals: { count: 2, total_amount: '11600.000000' },
        },
      },
    });
    const { user } = renderApp('/invoices');
    const row = (name: string) => screen.getByRole('link', { name }).closest('tr');

    expect(await screen.findByText('11 600 DA')).toBeInTheDocument();
    expect(row('FAC-2026-0001')).toHaveTextContent('Non payée');
    expect(row('AV-2026-0001')).toHaveTextContent('Avoir sur FAC-2026-0001');
    expect(row('AV-2026-0001')).toHaveTextContent('− 400 DA');
    expect(row('FAC-2026-0002')).toHaveTextContent(/Client de passage.*Annulée/);
    expect(row('FAC-2026-0002')).not.toHaveTextContent('Non payée');

    await choose(user, screen.getByLabelText('Type'), 'Avoirs');
    await waitFor(() =>
      expect(api.to(`GET ${WS}/invoices`).at(-1)?.params).toMatchObject({ kind: 'credit_note' })
    );
  });
});

describe('créances', () => {
  const amounts = {
    total: '137500.000000',
    not_due: '107500.000000',
    days_30: '30000.000000',
    days_60: '0.000000',
    days_90: '0.000000',
    older: '0.000000',
  };

  it('classe ce que doit chaque client selon son retard', async () => {
    fakeApi({
      ...routes(['view_sales']),
      [`GET ${WS}/customers/receivables`]: {
        body: {
          ...paginated([
            {
              ...amounts,
              customer: { id: 'cus-1', code: 'CLI-0001', name: 'Bazar El Baraka', phone: null },
              sales_count: 2,
              oldest_on: '2026-12-01',
            },
          ]),
          totals: amounts,
        },
      },
    });
    renderApp('/customers?tab=receivables');
    const row = (await screen.findByRole('link', { name: 'Bazar El Baraka' })).closest('tr');
    expect(row).toHaveTextContent('Échéance la plus ancienne : 1 déc. 2026');
    expect(row).toHaveTextContent('1 à 30 jours : 30 000 DA');
    expect(row).not.toHaveTextContent('61 à 90 jours');
    expect(screen.getAllByText('137 500 DA')).toHaveLength(2);
  });
});

describe('paramètres des factures', () => {
  it('enregistre les mentions et montre le prochain numéro', async () => {
    const api = fakeApi({
      ...routes(['manage_workspace']),
      [`PUT ${WS}/invoice-settings`]: ({ body }) => ({
        body: { data: invoiceSettings(body) },
      }),
    });
    const { user } = renderApp('/settings?tab=invoices');
    await user.type(await screen.findByLabelText('Nom ou raison sociale'), 'Belkacem Import');
    const first = screen.getByLabelText('Premier numéro de 2026');
    await user.clear(first);
    await user.type(first, '58');
    const prefix = screen.getByLabelText('Début du numéro des factures');
    await user.clear(prefix);
    await user.type(prefix, 'f-1');
    expect(screen.getByText('Prochaine facture : F-1-2026-0058')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(
      await screen.findByText('De 1 à 8 lettres ou chiffres, en commençant par une lettre.')
    ).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/invoice-settings`)).toHaveLength(0);

    await user.clear(prefix);
    await user.type(prefix, 'fa');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Enregistré.')).toBeInTheDocument();
    expect(api.to(`PUT ${WS}/invoice-settings`)[0]?.body).toMatchObject({
      legal_name: 'Belkacem Import',
      registry: null,
      invoice_prefix: 'FA',
      first_number: 58,
    });
  });

  it('ne change plus le premier numéro une fois la numérotation commencée', async () => {
    const api = fakeApi({
      ...routes(['manage_workspace']),
      [`GET ${WS}/invoice-settings`]: {
        body: {
          data: invoiceSettings({ can_set_first_number: false, next_number: 'FAC-2026-0007' }),
        },
      },
      [`PUT ${WS}/invoice-settings`]: { body: { data: invoiceSettings() } },
    });
    const { user } = renderApp('/settings?tab=invoices');
    expect(await screen.findByLabelText('Premier numéro de 2026')).toBeDisabled();
    expect(screen.getByText('Prochaine facture : FAC-2026-0007')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.to(`PUT ${WS}/invoice-settings`)).toHaveLength(1));
    expect(api.to(`PUT ${WS}/invoice-settings`)[0]?.body).not.toHaveProperty('first_number');
  });
});
