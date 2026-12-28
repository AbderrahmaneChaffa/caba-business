import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  breathe,
  choose,
  demoAccounts,
  expectNoOverflow,
  loginAs,
  ready,
  shot,
  watchErrors,
} from './helpers';

/** Texte d'une case : ligne désignée par son premier texte, colonne par son titre. */
async function cell(page: Page, row: string | RegExp, column: string) {
  const titles = await page.locator('thead th').allTextContents();
  const index = titles.findIndex((title) => title.trim() === column);
  expect(index, `colonne « ${column} » parmi ${titles.join(', ')}`).toBeGreaterThanOrEqual(0);
  const line = page.locator('tbody tr, tfoot tr').filter({ hasText: row }).first();
  // Le nom de la colonne, affiché sur téléphone, précède la valeur
  return (await line.locator('td, th').nth(index).innerText()).replace(column, '').trim();
}
const download = async (page: Page, button: string) => {
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 40_000 }),
    page.getByRole('button', { name: button }).click(),
  ]);
  return { name: file.suggestedFilename(), content: readFileSync(await file.path()) };
};

test('rapports : chaque total s’ouvre sur ses opérations, puis se télécharge', async ({ page }) => {
  test.skip(!demoAccounts.has('owner'), 'comptes de démonstration absents (E2E_DEMO_FILE)');
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const title = page.getByRole('heading', { level: 1 });
  const present = (label: string) =>
    choose(page.getByRole('combobox', { name: 'Présentation' }), label);
  await loginAs(page, 'owner');
  await ready(page);
  await expect(page.getByRole('region', { name: 'Vos 12 derniers mois' })).toBeVisible();
  await shot(page, '140-tableau-de-bord-rapports', true);

  // Le chiffre du tableau de bord est le total du rapport qu'il ouvre
  const revenue = page
    .locator('dl > div')
    .filter({ hasText: 'Chiffre d’affaires' })
    .getByRole('link');
  const shown = (await revenue.innerText()).trim();
  await revenue.click();
  await expect(title).toHaveText('Ventes');
  await expect(page.getByRole('row', { name: /^Total/ })).toBeVisible();
  expect(await cell(page, /^Total/, 'Facturé, taxe et livraison comprises')).toBe(shown);

  await page.getByRole('navigation').getByRole('link', { name: 'Rapports' }).click();
  await ready(page);
  for (const section of ['Ce que vous gagnez', 'Votre activité', 'Vos fichiers'])
    await expect(page.getByRole('region', { name: section })).toBeVisible();
  await shot(page, '141-rapports', true);

  // Résultat, puis les ventes du mois, puis la vente
  await page.getByRole('link', { name: 'Résultat par mois' }).click();
  await ready(page);
  await shot(page, '142-rapport-resultat', true);
  const december = await cell(page, 'décembre 2026', 'Ventes');
  const row = page.getByRole('row', { name: /décembre 2026/ });
  await row.getByRole('link').first().click();
  await expect(title).toHaveText('Ventes');
  await expect(page.getByRole('row', { name: /^Total/ })).toBeVisible();
  expect(await cell(page, /^Total/, 'Ventes')).toBe(december);
  await expect(page.getByLabel('Du', { exact: true })).toHaveValue('01/12/2026');
  await shot(page, '143-rapport-ventes-du-mois', true);
  // Par code, de A à Z : les ventes de démonstration passent avant celles des autres parcours
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await page.getByRole('link', { name: 'DEMO-V4' }).click();
  await expect(title).toContainText('DEMO-V4');

  // Par client : le montant d'une ligne est le total de son détail
  await breathe(page);
  await page.goto('/reports/sales?group=customer');
  await ready(page);
  await expect(page.getByRole('region', { name: 'Par client' })).toBeVisible();
  await shot(page, '144-rapport-par-client', true);
  const bought = await cell(page, /Boutique El Baraka/, 'Ventes');
  await page
    .getByRole('table')
    .getByRole('link', { name: /Boutique El Baraka/ })
    .click();
  await expect(page.getByRole('row', { name: /RET-0001/ })).toBeVisible();
  expect(await cell(page, /^Total/, 'Ventes')).toBe(bought);
  await page.getByRole('button', { name: /Retirer le filtre Client/ }).click();
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await expect(page.getByRole('row', { name: /Samir/ })).toBeVisible();
  await present('Par produit');
  await expect(page.getByRole('region', { name: 'Par produit' })).toBeVisible();
  await page.getByRole('button', { name: 'Marge', exact: true }).click();
  await expect(page).toHaveURL(/sort=-margin/);

  // Le coût d'un voyage mène à ses achats, quelle que soit leur date
  await breathe(page);
  await page.goto('/reports/trips');
  await ready(page);
  await shot(page, '145-rapport-voyages', true);
  const purchases = await cell(page, /Istanbul/, 'Achats');
  await page
    .getByRole('row', { name: /Istanbul/ })
    .getByRole('link')
    .nth(1)
    .click();
  await expect(title).toHaveText('Achats');
  await expect(page.getByRole('row', { name: /DEMO-A1/ })).toBeVisible();
  expect(await cell(page, /^Total/, 'Montant')).toBe(purchases);

  // Le relevé d'un client, depuis sa fiche
  await breathe(page);
  await page.goto('/reports/statement');
  await expect(page.getByText('Son relevé montre ses achats')).toBeVisible();
  await page.goto('/customers');
  await page
    .getByRole('link', { name: /Boutique El Baraka/ })
    .first()
    .click();
  const owed = page
    .getByRole('term')
    .filter({ hasText: /^Doit$/ })
    .locator('..')
    .locator('dd');
  const balance = (await owed.first().innerText()).trim();
  expect(balance).toMatch(/^[1-9][\d\s]* DA$/);
  await page.getByRole('link', { name: 'Relevé de compte' }).click();
  await expect(page.getByRole('row', { name: /^Total/ })).toBeVisible();
  expect(await cell(page, /^Total/, 'Solde')).toBe(balance);
  await shot(page, '146-releve', true);

  // Fichiers : un vrai classeur, un vrai PDF
  const sheet = await download(page, 'Excel');
  expect(sheet.name).toBe('Relevé de compte client.xlsx');
  expect(sheet.content.subarray(0, 2).toString()).toBe('PK');
  const [pdf] = await Promise.all([
    page.waitForResponse((response) => response.url().includes('format=pdf')),
    page.getByRole('button', { name: 'PDF' }).click(),
  ]);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  await page.goto('/reports');
  expect((await download(page, 'Tout exporter')).content.length).toBeGreaterThan(10_000);

  // Téléphone, puis arabe en sombre
  await breathe(page, 40);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, name] of [
    ['/dashboard', '147-tableau-de-bord-mobile'],
    ['/reports', '148-rapports-mobile'],
    ['/reports/sales?group=customer', '149-ventes-par-client-mobile'],
    ['/reports/result', '150-resultat-mobile'],
  ] as const) {
    await page.goto(path);
    await ready(page);
    await expectNoOverflow(page);
    await shot(page, name, true);
  }
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await breathe(page);
  await page.goto('/reports/result');
  await expect(title).toHaveText('النتيجة حسب الشهر');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '151-resultat-arabe-mobile', true);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/reports/sales?group=customer');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '152-ventes-arabe-tablette', true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/dashboard');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '153-tableau-de-bord-arabe', true);
  expect(errors).toEqual([]);
});
