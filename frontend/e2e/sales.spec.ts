import { expect, test } from '@playwright/test';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  fillOrder,
  loginAs,
  openAccount,
  prepare,
  ready,
  shot,
  watchErrors,
} from './helpers';

test('ventes : crédit, retours, remboursement et bénéfice exact', async ({ page, request }) => {
  test.setTimeout(300_000);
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

  // Le client se crée au milieu de la vente
  await breathe(page);
  await menu.getByRole('link', { name: 'Ventes' }).click();
  await page.getByRole('link', { name: 'Nouvelle vente' }).first().click();
  await page.getByRole('button', { name: 'Nouveau client' }).click();
  await dialog.getByLabel('Nom', { exact: true }).fill('Bazar El Baraka');
  await dialog.getByLabel('Téléphone').fill('0550 12 34 56');
  await dialog.getByLabel('Plafond de crédit').fill('5 000');
  await shot(page, '100-nouveau-client');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Client')).toContainText('Bazar El Baraka');

  // 120 montres à 100 DA, achetées 62,5 DA
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('120');
  await page.getByLabel('Prix (DA)').fill('100');
  await expect(page.getByText('En stock : 400 pcs')).toBeVisible();
  await expect(page.getByText(/^Bénéfice : 4\s500 DA · 37,5 % du prix de vente$/)).toHaveCount(2);
  await page.getByLabel('Il paie une partie').check();
  await page.getByLabel('Montant reçu').fill('5 000');
  await expect(page.getByText(/Bazar El Baraka vous devra 7\s000 DA/)).toBeVisible();
  await shot(page, '101-vente-saisie', true);
  await breathe(page);
  await page.getByRole('button', { name: 'Confirmer la vente' }).click();
  await expect(page.getByRole('heading', { name: 'VTE-0001' })).toBeVisible();
  await expect(page.getByText('Payée en partie')).toBeVisible();
  const profit = page.getByRole('region', { name: 'Bénéfice de la vente' });
  await expect(profit).toContainText(/4\s500 DA/);

  // 4 montres reviennent en bon état : moins à encaisser, et de retour en stock
  const returns = page.getByRole('region', { name: 'Retours' });
  await returns.getByRole('button', { name: 'Reprendre de la marchandise' }).click();
  await dialog.getByLabel('Quantité rendue : Montre classique').fill('4');
  await shot(page, '102-retour');
  await dialog.getByRole('button', { name: 'Enregistrer le retour' }).click();
  await expect(returns).toContainText('RET-0001');
  const payments = page.getByRole('region', { name: 'Paiements' });
  await expect(payments).toContainText(/Reste à encaisser6\s600 DA/);
  await breathe(page);
  await payments.getByRole('button', { name: 'Encaisser' }).click();
  await expect(dialog.getByLabel('Montant reçu')).toHaveValue('6600');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Payée', { exact: true })).toBeVisible();

  // 10 autres sont cassées : le client est remboursé, leur coût reste dans la vente
  await returns.getByRole('button', { name: 'Reprendre de la marchandise' }).click();
  await dialog.getByLabel('Quantité rendue : Montre classique').fill('10');
  await dialog.getByLabel('Peut être revendu : Montre classique').uncheck();
  await dialog.getByRole('button', { name: 'Enregistrer le retour' }).click();
  await expect(dialog.getByLabel('Montant rendu')).toHaveValue('1000');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);
  // 106 montres payées 10 600 DA ; 116 consommées à 62,5 DA
  await expect(profit).toContainText(/3\s350 DA/);
  await expect(returns).toContainText('non remis en stock');
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await shot(page, '103-vente', true);

  // Payée, elle ne se rouvre pas sans annuler l'argent reçu
  await breathe(page);
  await page.getByRole('button', { name: 'Rouvrir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rouvrir' }).click();
  await expect(
    page.getByText('Des paiements sont enregistrés. Annulez-les d’abord.')
  ).toBeVisible();

  await menu.getByRole('link', { name: 'Clients' }).click();
  await expect(page.getByRole('row', { name: /Bazar El Baraka/ })).toContainText('Rien à payer');
  await menu.getByRole('link', { name: 'Stock' }).click();
  await expect(page.getByRole('row', { name: /Montre classique/ })).toContainText('284 pcs');
  await page.getByRole('tab', { name: 'Mouvements' }).click();
  await expect(page.getByRole('list', { name: 'Mouvements' })).toContainText('VTE-0001');

  // Plus que le stock : refusé sur la ligne, rien n'est sorti
  await breathe(page);
  await menu.getByRole('link', { name: 'Ventes' }).click();
  await page.getByRole('link', { name: 'Nouvelle vente' }).first().click();
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('285');
  await expect(page.getByText('Il n’y en a pas assez : 284 pcs en stock.')).toBeVisible();
  await page.getByRole('button', { name: 'Reprendre ce prix' }).click();
  await expect(page.getByLabel('Prix (DA)')).toHaveValue('100');
  await page.getByRole('button', { name: 'Confirmer la vente' }).click();
  await expect(page.getByLabel('Quantité')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Quantité').fill('84');
  await page.getByRole('button', { name: 'Confirmer la vente' }).click();
  await expect(page.getByRole('heading', { name: 'VTE-0002' })).toBeVisible();
  await expect(page.getByText('Payée', { exact: true })).toBeVisible();

  // 10 600 + 8 400 de ventes, 3 350 + 3 150 de bénéfice
  await breathe(page);
  await menu.getByRole('link', { name: 'Tableau de bord' }).click();
  await ready(page);
  await expect(page.getByText('Chiffre d’affaires').locator('..')).toContainText(/19\s000 DA/);
  await expect(page.getByText('Marge', { exact: true }).locator('..')).toContainText(/6\s500 DA/);
  await shot(page, '104-tableau-de-bord', true);
  expect(errors).toEqual([]);
});

test('écrans des ventes : ordinateur, tablette, téléphone, arabe et sombre', async ({ page }) => {
  test.skip(!demoAccounts.has('owner'), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  // Le propriétaire sert déjà aux écrans du stock, et une personne n'a que 120 requêtes par minute
  await loginAs(page, 'admin');
  const pathOf = async (list: string, row: RegExp) => {
    await breathe(page, 20);
    await page.goto(list);
    await ready(page);
    return (
      (await page.getByRole('row', { name: row }).getByRole('link').getAttribute('href')) ?? ''
    );
  };
  const paths = {
    ventes: '/sales',
    vente: await pathOf('/sales?search=DEMO-V', /DEMO-V1/),
    credit: await pathOf('/sales?search=DEMO-V', /DEMO-V3/),
    brouillon: `${await pathOf('/sales?search=DEMO-V', /DEMO-V5/)}/edit`,
    clients: '/customers',
    client: await pathOf('/customers', /C-BARAKA/),
    produit: await pathOf('/products', /MONTRE/),
  };
  const tour = async (name: string) => {
    for (const [screen, path] of Object.entries(paths)) {
      await breathe(page, 20);
      await page.goto(path);
      await ready(page);
      await expectNoOverflow(page);
      await shot(page, `105-${name}-${screen}`, true);
    }
  };

  await tour('ordinateur');
  await page.setViewportSize({ width: 820, height: 1180 });
  await tour('tablette');
  await page.setViewportSize({ width: 390, height: 844 });
  await tour('telephone');

  // Les fenêtres de saisie tiennent aussi sur un téléphone
  await breathe(page, 20);
  await page.goto(paths.vente);
  await page.getByRole('button', { name: 'Reprendre de la marchandise' }).click();
  await page
    .getByLabel(/^Quantité rendue/)
    .first()
    .fill('1');
  await expectNoOverflow(page);
  await shot(page, '106-telephone-retour');
  await page.keyboard.press('Escape');

  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await tour('arabe');
  expect(errors).toEqual([]);
});
