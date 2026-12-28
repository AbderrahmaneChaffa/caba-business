import { expect, test, type Page } from '@playwright/test';
import { choose, expectNoOverflow, shot, watchErrors } from './helpers';

/** Vitrine publique, sur la boutique de démonstration. Demande que Caba Market soit ouvert. */

const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { name, level: 1 });

test('un visiteur cherche, filtre et ouvre une fiche', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/market');
  await expect(heading(page, 'Commandez directement aux commerçants')).toBeVisible();

  // Une faute de frappe trouve quand même
  const search = page.getByRole('searchbox', { name: 'Rechercher un produit' });
  await search.fill('ecouteur');
  await search.press('Enter');
  await expect(page).toHaveURL(/search=ecouteur/);
  await expect(page.getByRole('link', { name: /Écouteurs sans fil/ })).toBeVisible();
  await search.fill('montrre classiqe');
  await search.press('Enter');
  await expect(page.getByText('Voici ce qui s’en rapproche')).toBeVisible();
  await expect(page.getByRole('link', { name: /Montre classique/ })).toBeVisible();

  // Filtres et tris, dans l'adresse
  await page
    .getByRole('navigation', { name: 'Catégories' })
    .getByRole('link', { name: 'Téléphones et accessoires' })
    .click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await choose(page.getByRole('combobox', { name: 'Trier' }), 'price');
  await expect(page.getByRole('article').first()).toContainText('Coque');
  await page.getByLabel('De', { exact: true }).fill('1000');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await expect(page.getByRole('article')).toHaveCount(4);
  await page.getByLabel('En stock').check();
  await expect(page.getByRole('article')).toHaveCount(3);

  // Fiche : photos, livraison, boutique
  await page.getByRole('link', { name: /Montre classique/ }).click();
  await expect(heading(page, /Montre classique/)).toBeVisible();
  await page.getByRole('button', { name: 'Photo suivante' }).click();
  await expect(page.getByRole('button', { name: 'Photo 2' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await choose(page.getByLabel('Livraison dans la wilaya'), '31');
  await expect(page.getByText('2 à 3 jours')).toBeVisible();
  await choose(page.getByLabel('Livraison dans la wilaya'), '1');
  await expect(page.getByText('Cette boutique ne livre pas')).toBeVisible();
  await page.getByRole('link', { name: /Vendu par/ }).click();
  await expect(heading(page, /Caba Démo/)).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('aucune page ne déborde sur un téléphone, en arabe', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => localStorage.setItem('locale', 'ar'));
  for (const path of [
    '',
    '/search?promo=1&in_stock=1&min_price=100',
    '/shops',
    '/shops/caba-demo',
  ]) {
    await page.goto(`/market${path}`);
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expectNoOverflow(page);
  }
  await page.goto('/market/search');
  await page.getByRole('button', { name: 'تصفية' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByLabel('متوفر').check();
  await shot(page, 'market-filtres-ar');
  await page.getByRole('button', { name: /^عرض/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('un visiteur ne télécharge ni l’application du commerçant ni les autres langues', async ({
  page,
}) => {
  const files: string[] = [];
  page.on('response', (response) => files.push(new URL(response.url()).pathname));
  const workers = () =>
    page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const languages = () =>
    files.flatMap((path) => /^\/assets\/(fr|ar|en)-/.exec(path)?.[1] ?? []).sort();

  await page.goto('/market', { waitUntil: 'networkidle' });
  await expect(heading(page, 'Commandez directement aux commerçants')).toBeVisible();
  expect(await workers()).toBe(0);
  expect(languages()).toEqual(['fr']);

  await page.getByRole('button', { name: 'Langue' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Shops' }).first()).toBeVisible();
  expect(languages()).toEqual(['en', 'fr']);

  // Le commerçant, lui, garde l'application pour travailler hors connexion
  await page.getByRole('link', { name: 'Caba Business', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(workers).toBe(1);
});
