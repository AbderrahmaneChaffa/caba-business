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

test('stock : réception en deux fois, comptage, transfert et alerte', async ({ page, request }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  await prepare(page);
  await breathe(page);
  await fillOrder(page);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page.getByRole('heading', { name: 'PUR-0001' })).toBeVisible();

  // Six cartons sur dix
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await dialog.getByLabel('Une partie seulement').check();
  await expect(dialog.getByLabel('Quantité reçue : Montre classique')).toHaveValue('10');
  await dialog.getByLabel('Quantité reçue : Montre classique').fill('6');
  await shot(page, '60-reception-partielle');
  await dialog.getByRole('button', { name: 'Enregistrer la réception' }).click();
  await expect(page.getByText('Reçu en partie')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Marchandise' })).toContainText('reçu : 240 pcs');
  const receptions = page.getByRole('region', { name: 'Réceptions' });
  await expect(receptions).toContainText('REC-0001 · Dépôt principal');

  await breathe(page);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await menu.getByRole('link', { name: 'Stock' }).click();
  const row = page.getByRole('row', { name: /Montre classique/ });
  await expect(row).toContainText('240 pcs');
  await expect(row).toContainText('6 ctn');
  await expect(row).toContainText(/15\s000 DA/);

  // Un second dépôt : le choix du dépôt n'apparaît qu'à partir de là
  await page.getByRole('tab', { name: 'Dépôts' }).click();
  await page.getByRole('button', { name: 'Ajouter un dépôt' }).click();
  await dialog.getByLabel('Nom').fill('Boutique');
  await dialog.getByLabel('Ville').fill('Alger');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('list', { name: 'Dépôts' })).toContainText('Boutique');

  await breathe(page);
  await page.getByRole('tab', { name: 'Produits' }).click();
  await page.getByRole('link', { name: 'Montre classique' }).click();
  await page.getByRole('button', { name: 'Corriger le stock' }).click();
  await expect(dialog.getByText('En stock : 240 pcs')).toBeVisible();
  await dialog.getByLabel('Quantité comptée').fill('237');
  await expect(dialog.getByText('Après : 237 pcs')).toBeVisible();
  await shot(page, '61-comptage');
  await dialog.getByRole('button', { name: 'Enregistrer la correction' }).click();
  const latest = page.getByRole('region', { name: 'Derniers mouvements' });
  await expect(latest).toContainText('-3 pcs');

  // Un carton part vers la boutique, il n'est compté là-bas qu'à son arrivée
  await page.getByRole('button', { name: 'Transférer' }).click();
  await dialog.getByLabel('Quantité').fill('1');
  await dialog.getByLabel('Unité').selectOption({ label: 'Carton (ctn)' });
  await dialog.getByLabel('La marchandise est encore en route').check();
  await shot(page, '62-transfert');
  await dialog.getByRole('button', { name: 'Enregistrer le transfert' }).click();
  await expect(page.getByRole('region', { name: 'Où se trouve-t-il ?' })).toContainText(
    '40 pcs en route'
  );
  await breathe(page);
  await menu.getByRole('link', { name: 'Stock' }).click();
  await page.getByRole('tab', { name: 'Transferts' }).click();
  await page.getByRole('button', { name: 'Confirmer l’arrivée' }).click();
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByText('Arrivé', { exact: true })).toBeVisible();

  // Des pièces ont bougé : la première réception ne s'annule plus
  await breathe(page);
  await menu.getByRole('link', { name: 'Achats' }).click();
  await page.getByRole('link', { name: 'Saatçi Toptan' }).click();
  await receptions.getByRole('button', { name: 'Annuler REC-0001' }).click();
  await dialog.getByLabel('Motif').fill('Essai');
  await dialog.getByRole('button', { name: 'Annuler la réception' }).click();
  await expect(dialog.getByText(/déjà été sorties ou déplacées/)).toBeVisible();
  await page.keyboard.press('Escape');

  // Le reste arrive
  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer la réception' }).click();
  await expect(page.getByRole('button', { name: 'Rouvrir' })).toBeVisible();
  await expect(receptions).toContainText('REC-0002');
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await shot(page, '63-achat-recu', true);

  // Alerte : 397 pièces en stock, seuil à 400
  await breathe(page);
  await menu.getByRole('link', { name: 'Produits' }).click();
  await page.getByRole('link', { name: 'Montre classique' }).click();
  await expect(page.getByRole('region', { name: 'Stock' })).toContainText('397 pcs');
  await page.getByRole('link', { name: 'Modifier' }).click();
  await page.getByLabel('M’alerter quand il en reste (Pièce)').fill('400');
  await shot(page, '64-produit-saisie', true);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('region', { name: 'Stock' })).toContainText('Stock bas');
  await shot(page, '64-produit', true);
  await breathe(page);
  await menu.getByRole('link', { name: 'Tableau de bord' }).click();
  await expect(page.getByText('1 produit est à racheter.')).toBeVisible();
  await expect(page.getByText('Valeur du stock').locator('..')).toContainText(/24\s813 DA/);
  await ready(page);
  await shot(page, '64-tableau-de-bord', true);
  await page.getByRole('link', { name: 'Voir la liste' }).click();
  await expect(row).toContainText('Stock bas');

  expect(errors).toEqual([]);
});

test('écrans du stock : ordinateur, tablette, téléphone, arabe et sombre', async ({ page }) => {
  test.skip(!demoAccounts.has('owner'), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await loginAs(page, 'owner');
  await page.goto('/inventory');
  await ready(page);
  const product = await page
    .getByRole('row', { name: /MONTRE/ })
    .getByRole('link')
    .getAttribute('href');
  const purchase = async () => {
    await page.goto('/purchases');
    await page
      .getByRole('row', { name: /DEMO-A2/ })
      .getByRole('link')
      .first()
      .click();
  };
  const tour = async (name: string) => {
    for (const [screen, path] of Object.entries({
      produits: '/inventory',
      mouvements: '/inventory?tab=movements',
      transferts: '/inventory?tab=transfers',
      depots: '/inventory?tab=warehouses',
      valeur: '/inventory?tab=valuation',
      fiche: product ?? '',
    })) {
      await breathe(page, 20);
      await page.goto(path);
      await ready(page);
      await expectNoOverflow(page);
      await shot(page, `65-${name}-${screen}`, true);
    }
    await breathe(page, 20);
    await purchase();
    await ready(page);
    await expectNoOverflow(page);
    await shot(page, `65-${name}-achat`, true);
  };

  await tour('ordinateur');
  await page.setViewportSize({ width: 820, height: 1180 });
  await tour('tablette');
  await page.setViewportSize({ width: 390, height: 844 });
  await tour('telephone');

  // Les fenêtres de saisie tiennent aussi sur un téléphone
  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await page.getByLabel('Une partie seulement').check();
  await expectNoOverflow(page);
  await shot(page, '66-telephone-reception');
  await breathe(page, 20);
  await page.goto(product ?? '');
  await page.getByRole('button', { name: 'Corriger le stock' }).click();
  await page.getByLabel('Ajouter').check();
  await expectNoOverflow(page);
  await shot(page, '66-telephone-correction');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Transférer' }).click();
  await expectNoOverflow(page);
  await shot(page, '66-telephone-transfert');

  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await tour('arabe');
  expect(errors).toEqual([]);
});
