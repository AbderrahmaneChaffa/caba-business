import { expect, test, type Page } from '@playwright/test';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  fillOrder,
  loginAs,
  mailedAttachment,
  openAccount,
  prepare,
  ready,
  shot,
  watchErrors,
} from './helpers';

const YEAR = new Date().getFullYear();

/** Le PDF s'ouvre dans un autre onglet ; ce qui compte est que l'API en a rendu un vrai. */
async function expectPdf(page: Page, button: string) {
  const answered = page.waitForResponse((response) => /\/pdf$|\/documents\//.test(response.url()));
  await page.getByRole('button', { name: button }).click();
  const response = await answered;
  expect(response.headers()['content-type']).toBe('application/pdf');
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
}

test('factures : identité, numéro repris, e-mail, avoir et créance', async ({ page, request }) => {
  test.setTimeout(360_000);
  const errors = watchErrors(page);
  const dialog = page.getByRole('dialog');
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await openAccount(page, request);
  await prepare(page);
  await breathe(page);
  await fillOrder(page);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer la réception' }).click();
  await expect(page.getByRole('region', { name: 'Réceptions' })).toContainText('REC-0001');

  // L'entreprise a déjà fait 57 factures cette année sur un carnet
  await breathe(page);
  await menu.getByRole('link', { name: 'Paramètres' }).click();
  await page.getByRole('tab', { name: 'Factures' }).click();
  await page.locator('input[type=file]').setInputFiles('public/icons/icon-192x192.png');
  await expect(page.getByRole('img', { name: 'Logo' })).toBeVisible();
  await page.getByLabel('Nom ou raison sociale').fill('Atelier Belkacem');
  await page.getByLabel('Adresse', { exact: true }).fill('12, rue Didouche Mourad');
  await page.getByLabel('Ville').fill('Sétif');
  await page.getByLabel('Registre du commerce (RC)').fill('19/00-1234567 A 26');
  await page.getByLabel(`Premier numéro de ${YEAR}`).fill('58');
  await expect(page.getByText(`Prochaine facture : FAC-${YEAR}-0058`)).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Enregistré.').last()).toBeVisible();
  await shot(page, '110-parametres-factures', true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoOverflow(page);
  await shot(page, '110-telephone-parametres-factures', true);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Une vente à crédit, payée en partie
  await breathe(page);
  await menu.getByRole('link', { name: 'Ventes' }).click();
  await page.getByRole('link', { name: 'Nouvelle vente' }).first().click();
  await page.getByRole('button', { name: 'Nouveau client' }).click();
  const email = `client-${Date.now()}@example.test`;
  await dialog.getByLabel('Nom', { exact: true }).fill('Bazar El Baraka');
  await dialog.getByLabel('Adresse e-mail').fill(email);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('120');
  await page.getByLabel('Prix (DA)').fill('100');
  await page.getByLabel('Il paie une partie').check();
  await page.getByLabel('Montant reçu').fill('5 000');
  await page.getByRole('button', { name: 'Confirmer la vente' }).click();
  await expect(page.getByRole('heading', { name: 'VTE-0001' })).toBeVisible();

  await breathe(page);
  const documents = page.getByRole('region', { name: 'Facture et documents' });
  await expectPdf(page, 'Bon de livraison (PDF)');
  await documents.getByRole('button', { name: 'Faire la facture' }).click();
  await shot(page, '111-nouvelle-facture');
  await dialog.getByRole('button', { name: 'Faire la facture' }).click();
  await expect(documents).toContainText(`FAC-${YEAR}-0058`);
  await expectPdf(page, `Ouvrir le PDF FAC-${YEAR}-0058`);

  // Le client reçoit le PDF
  await documents.getByRole('button', { name: `Envoyer FAC-${YEAR}-0058` }).click();
  await expect(dialog.getByLabel('Adresse e-mail du client')).toHaveValue(email);
  await dialog.getByRole('button', { name: 'Envoyer' }).click();
  await expect(documents).toContainText('Envoyée par e-mail');
  expect(await mailedAttachment(request, email)).toEqual({
    name: `FAC-${YEAR}-0058.pdf`,
    type: 'application/pdf',
  });

  // 4 montres reviennent : l'avoir corrige la facture
  await breathe(page);
  const returns = page.getByRole('region', { name: 'Retours' });
  await returns.getByRole('button', { name: 'Reprendre de la marchandise' }).click();
  await dialog.getByLabel('Quantité rendue : Montre classique').fill('4');
  await dialog.getByRole('button', { name: 'Enregistrer le retour' }).click();
  await returns.getByRole('button', { name: 'Faire l’avoir RET-0001' }).click();
  await dialog.getByRole('button', { name: 'Faire l’avoir' }).click();
  await expect(returns).toContainText(`Avoir AV-${YEAR}-0001`);
  await expectPdf(page, `Ouvrir le PDF AV-${YEAR}-0001`);
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await shot(page, '112-vente-facturee', true);

  // Un avoir s'appuie sur la facture : elle ne s'annule pas avant lui
  await breathe(page);
  await documents.getByRole('button', { name: `Annuler FAC-${YEAR}-0058` }).click();
  await dialog.getByRole('textbox').fill('Essai');
  await dialog.getByRole('button', { name: 'Annuler la facture' }).click();
  await expect(page.getByText('Cette facture a un avoir. Annulez-le d’abord.')).toBeVisible();

  await menu.getByRole('link', { name: 'Factures' }).click();
  await expect(page.getByText(/^11\s600 DA$/)).toBeVisible();
  await expect(page.getByRole('row', { name: /AV-/ })).toContainText(/− 400 DA/);
  await menu.getByRole('link', { name: 'Clients' }).click();
  await page.getByRole('tab', { name: 'Créances' }).click();
  await expect(page.getByRole('row', { name: /Bazar El Baraka/ })).toContainText(/6\s600 DA/);
  expect(errors).toEqual([]);
});

test('écrans des factures : ordinateur, tablette, téléphone, arabe et sombre', async ({ page }) => {
  test.skip(!demoAccounts.has('manager'), 'E2E_DEMO_FILE absent : « php artisan demo:setup »');
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await loginAs(page, 'manager');
  await page.goto('/sales?search=DEMO-V');
  await ready(page);
  const invoiced = page.getByRole('row', { name: /DEMO-V1/ }).getByRole('link');
  const draft = page.getByRole('row', { name: /DEMO-V5/ }).getByRole('link');
  const paths = {
    factures: '/invoices',
    creances: '/customers?tab=receivables',
    vente: (await invoiced.getAttribute('href')) ?? '',
    devis: (await draft.getAttribute('href')) ?? '',
  };
  const tour = async (name: string) => {
    for (const [screen, path] of Object.entries(paths)) {
      await breathe(page, 20);
      await page.goto(path);
      await ready(page);
      await expectNoOverflow(page);
      await shot(page, `115-${name}-${screen}`, true);
    }
  };

  await tour('ordinateur');
  await expectPdf(page, 'Devis (PDF)');
  await page.setViewportSize({ width: 820, height: 1180 });
  await tour('tablette');
  await page.setViewportSize({ width: 390, height: 844 });
  await tour('telephone');
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await tour('arabe');
  expect(errors).toEqual([]);
});
