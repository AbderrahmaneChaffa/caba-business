import { expect, test } from '@playwright/test';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  loginAs,
  openAccount,
  ready,
  shot,
  watchErrors,
} from './helpers';

test('dépense : répartition au poids, à la main, budget du voyage et annulation', async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openAccount(page, request);

  // Deux produits : l'un sans poids
  await page.goto('/suppliers/new');
  await page.getByLabel('Nom', { exact: true }).fill('Saatçi Toptan');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Saatçi Toptan' })).toBeVisible();
  for (const [name, weight] of [
    ['Montre', '0,1'],
    ['Bracelet', ''],
  ] as const) {
    await page.goto('/products/new');
    await page.getByLabel('Nom', { exact: true }).fill(name);
    if (weight) await page.getByLabel(/^Poids/).fill(weight);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.goto('/trips/new');
  await page.getByLabel('Nom', { exact: true }).fill('Istanbul');
  await page.getByLabel('Pays').selectOption('TR');
  await page.getByLabel('Devise principale').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Budget total (DA)').fill('100 000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul' })).toBeVisible();
  await breathe(page);

  // La dépense arrive avant les achats : elle attend, puis se répartit seule
  const tripUrl = page.url();
  const expenses = page.getByRole('region', { name: 'Dépenses' });
  await expenses.getByRole('link', { name: 'Nouvelle dépense' }).click();
  await page.getByLabel('Catégorie').selectOption({ label: 'Transport et expédition' });
  await page.getByLabel('Montant', { exact: true }).fill('120');
  await page.getByLabel('Valeur de 1 EUR en dinars').fill('250');
  await expect(page.getByText(/^30\s000 DA$/)).toBeVisible();
  await page.getByLabel('Payé à').fill('Transitaire');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Transitaire' })).toBeVisible();
  const expenseUrl = page.url();
  const allocation = page.getByRole('region', { name: 'Répartition sur les produits' });
  await expect(allocation).toContainText('Aucun achat commandé pour l’instant');

  await page.goto(tripUrl);
  await page
    .getByRole('region', { name: 'Achats' })
    .getByRole('link', { name: 'Nouvel achat' })
    .click();
  await page
    .getByLabel('Fournisseur', { exact: true })
    .selectOption({ label: 'Saatçi Toptan (SUP-0001)' });
  await page.getByLabel('Valeur de 1 EUR en dinars').fill('250');
  for (const [index, name, price] of [
    [0, 'Montre', '30'],
    [1, 'Bracelet', '10'],
  ] as const) {
    if (index) await page.getByRole('button', { name: 'Ajouter un produit' }).click();
    await page.getByRole('combobox', { name: `Produit ${index + 1}` }).fill(name);
    await page.getByRole('option', { name: new RegExp(name) }).click();
    await page.getByLabel('Quantité').nth(index).fill('10');
    await page.getByLabel('Prix (EUR)').nth(index).fill(price);
  }
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page.getByRole('heading', { name: 'PUR-0001' })).toBeVisible();
  await breathe(page);

  // Transport : le poids d'habitude, mais celui du bracelet manque
  await page.goto(expenseUrl);
  await expect(allocation).toContainText('le poids d’un ou plusieurs produits manque');
  await allocation.getByRole('button', { name: 'Modifier la répartition' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('strong')).toHaveText('Bracelet');
  await dialog.getByLabel('Répartir').selectOption({ label: 'Selon la valeur' });
  await expect(dialog.getByRole('row', { name: /Montre/ })).toContainText('90 EUR');
  await shot(page, '60-depense-repartition');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(allocation.getByRole('row', { name: /Montre/ })).toContainText(/22\s500 DA/);
  await expect(allocation.getByRole('row', { name: /Bracelet/ })).toContainText(/7\s500 DA/);

  // À la main : la somme doit tomber juste
  await allocation.getByRole('button', { name: 'Modifier la répartition' }).click();
  await dialog.getByLabel('Répartir').selectOption({ label: 'À la main' });
  await dialog.getByLabel('Part de Montre').fill('100');
  await expect(dialog.getByText('Reste à répartir')).toContainText('20 EUR');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByText(/La somme des parts/)).toBeVisible();
  await dialog.getByLabel('Part de Bracelet').fill('20');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(allocation.getByRole('row', { name: /Bracelet/ })).toContainText(/5\s000 DA/);
  await breathe(page);

  await page.goto(tripUrl);
  const budget = page.getByRole('region', { name: 'Budget' });
  await expect(budget).toContainText(/Achats100\s000 DADépenses30\s000 DA/);
  await expect(budget).toContainText(/Dépassement : 30\s000 DA/);
  // Le coût d'une montre : 30 EUR l'unité, plus sa part du transport
  const costs = page.getByRole('region', { name: 'Coût de revient' });
  await expect(costs).toContainText(/Montre.*10\s000 DApar pcssoit 40 EUR/);
  await expect(costs).toContainText(/Coût du voyage130\s000 DA/);
  await costs.getByText('Détail').first().click();
  await expect(costs.getByRole('row', { name: /Transport et expédition/ }).first()).toContainText(
    /2\s500 DA25\s000 DA/
  );
  await shot(page, '61-voyage-budget', true);
  await costs.getByRole('button', { name: 'Versions du coût' }).first().click();
  await expect(dialog.getByRole('listitem').first()).toContainText('En vigueur');
  await expect(dialog.getByRole('listitem').last()).toContainText(/7\s500 DA \/ pcs/);
  await shot(page, '63-versions-cout');
  await dialog.getByRole('button', { name: 'Fermer' }).click();

  await page.goto(expenseUrl);
  await page.getByRole('button', { name: 'Annuler la dépense' }).click();
  await dialog.getByLabel('Motif').fill('Doublon');
  await dialog.getByRole('button', { name: 'Annuler la dépense' }).click();
  await expect(page.getByText('Annulée par Amina Belkacem : Doublon')).toBeVisible();
  await page.goto(tripUrl);
  await expect(budget).toContainText('Dépenses0 DA');

  expect(errors).toEqual([]);
});

test('dépenses et coûts : liste, saisie et fiches sur téléphone, tablette et en arabe', async ({
  page,
}) => {
  test.skip(!demoAccounts.has('owner'), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await loginAs(page, 'owner');
  await page.goto('/expenses?search=Inspection');
  const detail = await page.getByRole('link', { name: /Inspection/ }).getAttribute('href');
  await page.goto('/purchases?search=DEMO-A1');
  const purchase = await page
    .getByRole('row', { name: /DEMO-A1/ })
    .getByRole('link')
    .getAttribute('href');

  for (const [width, name, language] of [
    [390, 'telephone', null],
    [820, 'tablette', null],
    [390, 'arabe', 'العربية'],
  ] as const) {
    await breathe(page);
    await page.setViewportSize({ width, height: 844 });
    if (language) {
      await page.getByRole('button', { name: /Langue/ }).click();
      await page.getByRole('menuitemradio', { name: language }).click();
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    }
    for (const [path, label] of [
      ['/expenses', 'liste'],
      ['/expenses/new', 'saisie'],
      [detail ?? '', 'fiche'],
      [purchase ?? '', 'cout'],
    ] as const) {
      await page.goto(path);
      await ready(page);
      const details = page.locator('details');
      if (await details.count()) await details.first().locator('summary').click();
      await expectNoOverflow(page);
      await shot(page, `62-depense-${label}-${name}`, true);
    }
  }
  expect(errors).toEqual([]);
});
