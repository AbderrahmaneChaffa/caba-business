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

test('rentabilité : du coût réel au prix décidé, à la vente et au résultat', async ({
  page,
  request,
}) => {
  test.setTimeout(360_000);
  const errors = watchErrors(page);
  const dialog = page.getByRole('dialog');
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await openAccount(page, request);
  await prepare(page);
  const tripUrl = page.url();
  await breathe(page);
  await fillOrder(page);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer la réception' }).click();
  await expect(page.getByRole('region', { name: 'Réceptions' })).toContainText('REC-0001');

  // 121 250 DA de frais sur 400 montres payées 25 000 DA : 365,625 DA pièce
  await breathe(page);
  await page.goto(tripUrl);
  await page
    .getByRole('region', { name: 'Dépenses' })
    .getByRole('link', { name: 'Nouvelle dépense' })
    .click();
  await page.getByLabel('Catégorie').selectOption({ label: 'Transport et expédition' });
  await page.getByLabel('Devise').selectOption({ label: 'DZD · dinar algérien' });
  await page.getByLabel('Montant', { exact: true }).fill('121 250');
  await page.getByLabel('Payé à').fill('Transitaire');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Transitaire' })).toBeVisible();

  await breathe(page);
  await menu.getByRole('link', { name: 'Rentabilité' }).click();
  await page.getByRole('tab', { name: 'Prix de vente' }).click();
  const row = page.getByRole('row', { name: /Montre classique/ });
  await expect(row).toContainText('365,625 DA');
  await expect(row).toContainText('Sans prix');
  await row.getByRole('link').click();
  await expect(page.getByLabel('Dernier arrivage')).toBeChecked();
  await page.getByRole('button', { name: /^Reprendre les prix à 30\s% de marge$/ }).click();
  await expect(page.getByLabel('Prix par pièce')).toHaveValue('550');
  await expect(page.getByLabel('Prix par carton')).toHaveValue('20900');
  await expect(
    page.getByRole('region', { name: 'Vos prix' }).getByText(/^Bénéfice : 184,38 DA · 33,5 %/)
  ).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer mes prix' }).click();
  await expect(page.getByRole('region', { name: 'Historique' })).toContainText('En vigueur');
  await shot(page, '120-prix-decides', true);

  // Une marge plus forte sur un coût essayé, sans rien changer aux prix décidés
  await breathe(page);
  await page.getByLabel('Autre coût').check();
  await page.getByLabel('Coût d’une pièce, en dinars').fill('400');
  await page.getByLabel('Marge visée, sur le prix de vente (%)').fill('45');
  const advised = page.getByRole('region', { name: 'Prix conseillés' });
  await expect(advised.getByRole('listitem').filter({ hasText: 'visée' })).toContainText(
    '750 DA / pcs'
  );
  await expect(page.getByLabel('Prix par pièce')).toHaveValue('550');

  // La vente propose le prix décidé, à la pièce puis au carton
  await menu.getByRole('link', { name: 'Ventes' }).click();
  await page.getByRole('link', { name: 'Nouvelle vente' }).first().click();
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await expect(page.getByLabel('Prix (DA)')).toHaveValue('550');
  await page.getByLabel('Unité', { exact: true }).selectOption({ label: 'Carton' });
  await expect(page.getByLabel('Prix (DA)')).toHaveValue('20900');
  await page.getByLabel('Unité', { exact: true }).selectOption({ label: 'Pièce' });
  await expect(page.getByLabel('Prix (DA)')).toHaveValue('550');
  await page.getByLabel('Quantité').fill('100');
  await expect(page.getByText(/^Bénéfice : 18\s437,50 DA · 33,5 % du prix de vente$/)).toHaveCount(
    2
  );
  await shot(page, '121-vente-prix-propose', true);
  await page.getByRole('button', { name: 'Confirmer la vente' }).click();
  await expect(page.getByRole('heading', { name: 'VTE-0001' })).toBeVisible();

  // Bénéfice et trésorerie ne disent pas la même chose
  await breathe(page);
  await menu.getByRole('link', { name: 'Rentabilité' }).click();
  const result = page.getByRole('region', { name: 'Ce que vous avez gagné' });
  await expect(result).toContainText(/Ventes, retours déduits55\s000 DA/);
  await expect(result).toContainText(/Bénéfice net18\s437,50 DA/);
  await expect(page.getByRole('region', { name: 'Argent reçu et versé' })).toContainText(
    /Différence-66\s250 DA/
  );
  await shot(page, '122-resultat', true);

  // 300 montres restent à vendre au prix du carton, 522,50 DA pièce
  await page.goto(tripUrl);
  const profit = page.getByRole('region', { name: 'Rentabilité' });
  await expect(profit).toContainText(/Résultat à ce jour-91\s250 DA/);
  await expect(profit).toContainText(/Résultat prévu65\s500 DA/);
  await shot(page, '123-voyage', true);
  expect(errors).toEqual([]);
});

test('écrans de la rentabilité : ordinateur, tablette, téléphone, arabe et sombre', async ({
  page,
}) => {
  test.skip(!demoAccounts.has('manager'), 'E2E_DEMO_FILE absent : « php artisan demo:setup »');
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await loginAs(page, 'manager');
  await page.goto('/profitability?tab=prices');
  await ready(page);
  const priced = page.getByRole('row', { name: /MONTRE/ }).getByRole('link');
  const paths = {
    resultat: '/profitability',
    voyages: '/profitability?tab=trips',
    produits: '/profitability?tab=products',
    prix: '/profitability?tab=prices',
    article: (await priced.getAttribute('href')) ?? '',
  };
  const tour = async (name: string) => {
    for (const [screen, path] of Object.entries(paths)) {
      await breathe(page, 20);
      await page.goto(path);
      await ready(page);
      await expectNoOverflow(page);
      await shot(page, `125-${name}-${screen}`, true);
    }
  };

  await tour('ordinateur');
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
