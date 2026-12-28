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

/** Formulaires et listes qui portent des champs de sélection ou de date. */
const PAGES = [
  ['fournisseur', '/suppliers/new'],
  ['produit', '/products/new'],
  ['achat', '/purchases/new'],
  ['depense', '/expenses/new'],
  ['voyage', '/trips/new'],
  ['vente', '/sales/new'],
  ['clients', '/customers'],
  ['stock', '/inventory'],
  ['parametres', '/settings'],
  ['achats', '/purchases'],
  ['ventes', '/sales'],
  ['taux', '/exchange-rates'],
] as const;

const SCREENS = [
  ['ordinateur', { width: 1280, height: 900 }],
  ['tablette', { width: 820, height: 1180 }],
  ['telephone', { width: 390, height: 844 }],
] as const;

/** Tout champ de sélection ouvert tient dans l'écran, et se referme sans rien changer. */
async function openEachField(page: Page) {
  const fields = page.locator('main [role="combobox"][data-value]:enabled');
  const { width = 0, height = 0 } = page.viewportSize() ?? {};
  for (let index = 0; index < (await fields.count()); index++) {
    const field = fields.nth(index);
    const before = await field.getAttribute('data-value');
    await field.click();
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    // Le temps que le panneau se place
    await expect(async () => {
      const box = await list.boundingBox();
      expect(box, 'liste affichée').not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
    }).toPass({ timeout: 4000 });
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(field).toHaveAttribute('data-value', before ?? '');
  }
}

test('sélections : chaque liste s’ouvre et tient à l’écran, du téléphone à l’ordinateur', async ({
  page,
}) => {
  test.skip(!demoAccounts.has('owner'), 'comptes de démonstration absents (E2E_DEMO_FILE)');
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await loginAs(page, 'owner');
  for (const [name, path] of PAGES) {
    await breathe(page);
    await page.goto(path);
    await ready(page);
    for (const [screen, viewport] of SCREENS) {
      await page.setViewportSize(viewport);
      await openEachField(page);
      await expectNoOverflow(page);
      await shot(page, `200-${name}-${screen}`);
    }
  }
  expect(errors).toEqual([]);
});

test('sélections : pays, devise et date au clavier, sur ordinateur', async ({ page }) => {
  test.skip(!demoAccounts.has('owner'), 'comptes de démonstration absents (E2E_DEMO_FILE)');
  const errors = watchErrors(page);
  await loginAs(page, 'owner');
  await page.goto('/trips/new');
  const country = page.getByLabel('Pays');
  await country.focus();
  await page.keyboard.type('egy');
  await expect(page.getByRole('option')).toHaveCount(1);
  await shot(page, '210-recherche-pays');
  await page.keyboard.press('Enter');
  await expect(country).toContainText('Égypte');
  await expect(country).toBeFocused();

  await page.getByLabel('Départ', { exact: true }).fill('20122026');
  await expect(page.getByLabel('Départ', { exact: true })).toHaveValue('20/12/2026');
  await page.getByRole('button', { name: 'Ouvrir le calendrier : Retour' }).click();
  await expect(page.getByRole('grid')).toBeVisible();
  await shot(page, '211-calendrier');
  await page.getByRole('button', { name: 'Aujourd’hui' }).click();
  await expect(page.getByLabel('Retour', { exact: true })).toHaveValue(/^\d\d\/\d\d\/\d{4}$/);
  expect(errors).toEqual([]);
});

test('sélections : en arabe et en sombre, sur téléphone', async ({ page }) => {
  test.skip(!demoAccounts.has('owner'), 'comptes de démonstration absents (E2E_DEMO_FILE)');
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'owner');
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.goto('/purchases/new');
  await ready(page);
  await page.getByLabel('المورد', { exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'المورد' })).toBeVisible();
  await shot(page, '220-arabe-sombre-fournisseurs');
  await page.keyboard.press('Escape');
  await choose(page.getByLabel('العملة', { exact: true }), 1);
  await page.getByRole('textbox', { name: 'تاريخ الطلب' }).click();
  await expect(page.getByRole('grid')).toBeVisible();
  await shot(page, '221-arabe-sombre-calendrier');
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});
