import { expect, test, type Page } from '@playwright/test';
import { breathe, expectNoOverflow, openAccount, shot, watchErrors } from './helpers';

const today = new Date().toISOString().slice(0, 10);

/** Fournisseur, produit en cartons de 40 et argent changé à 250 : le minimum pour acheter. */
async function prepare(page: Page) {
  await page.goto('/suppliers/new');
  await page.getByLabel('Nom', { exact: true }).fill('Saatçi Toptan');
  await page.getByLabel('Pays').selectOption('TR');
  await page.getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Saatçi Toptan' })).toBeVisible();

  await page.goto('/products/new');
  await page.getByLabel('Nom', { exact: true }).fill('Montre classique');
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await page.getByLabel('Conditionnement', { exact: true }).selectOption({ label: 'Carton (ctn)' });
  await page.getByLabel('Contenu (Pièce)').fill('40');
  await page.getByLabel('Unité d’achat habituelle').selectOption({ label: 'Carton (ctn)' });
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Montre classique' })).toBeVisible();

  await page.goto('/trips/new');
  await page.getByLabel('Nom', { exact: true }).fill('Istanbul');
  await page.getByLabel('Pays').selectOption('TR');
  await page.getByLabel('Devise principale').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Budget total (DA)').fill('50 000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle opération' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant remis').fill('25 000');
  await dialog.getByLabel('Montant reçu').fill('100');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('region', { name: 'Change et taux' })).toContainText('100 EUR');
}

/** 10 cartons de 40 montres à 10 EUR, soit 100 EUR et 25 000 DA. */
async function fillOrder(page: Page) {
  await page
    .getByRole('region', { name: 'Achats' })
    .getByRole('link', { name: 'Nouvel achat' })
    .click();
  await page
    .getByLabel('Fournisseur', { exact: true })
    .selectOption({ label: 'Saatçi Toptan (SUP-0001)' });
  await expect(page.getByLabel('Devise').locator('option:checked')).toHaveText('EUR · euro');
  await expect(page.getByText('Vide : 250 DA, votre dernier taux connu.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('10');
  await page.getByLabel('Prix (EUR)').fill('10');
  await expect(page.getByText('400 pcs')).toBeVisible();
  await expect(page.getByText(/^25\s000 DA$/)).toBeVisible();
}

test('achat : commande, deux paiements, écart de change, réception et historique', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  await prepare(page);
  await breathe(page);
  await fillOrder(page);
  await shot(page, '40-achat-saisie', true);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page.getByRole('heading', { name: 'PUR-0001' })).toBeVisible();
  const goods = page.getByRole('region', { name: 'Marchandise' });
  await expect(goods).toContainText('0,25 EUR / pcs · 62,5 DA / pcs');

  // Un taux enregistré ensuite ne change pas cet achat ; il sert au paiement
  const payments = page.getByRole('region', { name: 'Paiements' });
  const dialog = page.getByRole('dialog');
  await payments.getByRole('button', { name: 'Ajouter un paiement' }).click();
  await dialog.getByLabel('Montant versé').fill('40');
  await dialog.getByLabel('Valeur de 1 EUR en dinars').fill('260');
  await dialog.getByLabel('Moyen de paiement').selectOption({ label: 'Espèces' });
  await expect(dialog.getByText(/Soit 10\s400 DA/)).toBeVisible();
  await shot(page, '41-achat-paiement');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(payments).toContainText('Payé40 EUR');
  await expect(payments).toContainText('Reste à payer60 EUR');
  await expect(payments).toContainText(/\+400 DA/);

  // Le reste en dinars : le montant déduit est celui accepté par le fournisseur
  await payments.getByRole('button', { name: 'Ajouter un paiement' }).click();
  await dialog.getByLabel('Montant versé').fill('15 000');
  await dialog.getByLabel('Devise').selectOption({ label: 'DZD · dinar algérien' });
  await dialog.getByLabel('Montant déduit de l’achat (EUR)').fill('61');
  await dialog.getByLabel('Moyen de paiement').selectOption({ label: 'Virement bancaire' });
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByText(/dépasse/)).toBeVisible();
  await dialog.getByLabel('Montant déduit de l’achat (EUR)').fill('60');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(payments).toContainText('Reste à payer0 EUR');
  await expect(payments.getByRole('button', { name: 'Ajouter un paiement' })).toHaveCount(0);

  // Payé, il ne s'annule plus
  await page.getByRole('button', { name: 'Annuler l’achat' }).click();
  await dialog.getByLabel('Motif').fill('Essai');
  await dialog.getByRole('button', { name: 'Annuler l’achat' }).click();
  await expect(page.getByText('Cet achat a des paiements. Annulez-les d’abord.')).toBeVisible();

  await page.getByRole('button', { name: 'Réceptionner' }).click();
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByRole('button', { name: 'Rouvrir' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Modifier' })).toHaveCount(0);
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await shot(page, '42-achat', true);

  await breathe(page);
  // Budget du voyage, historique de prix du produit, liste et tableau de bord
  await page.getByRole('link', { name: 'Istanbul' }).click();
  await expect(page.getByRole('region', { name: 'Budget' })).toContainText(/25\s000 DA \(50 %\)/);
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Achats' })).toContainText('PUR-0001');
  await shot(page, '43-voyage-achats', true);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await menu.getByRole('link', { name: 'Achats' }).click();
  await expect(page.getByText('Commandé et reçu')).toBeVisible();
  await shot(page, '44-achats');
  await menu.getByRole('link', { name: 'Produits' }).click();
  await page.getByRole('link', { name: 'Montre classique' }).click();
  await expect(page.getByRole('region', { name: 'Prix d’achat obtenus' })).toContainText(
    '0,25 EUR / pcs'
  );
  await menu.getByRole('link', { name: 'Tableau de bord' }).click();
  await expect(page.getByRole('main')).toContainText(/25\s000/);

  expect(errors).toEqual([]);
});

test('achats sur téléphone, tablette et en arabe', async ({ page, request }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const settled = async (name: string) => {
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await expectNoOverflow(page);
    await shot(page, name, true);
  };

  await breathe(page);
  await fillOrder(page);
  await page.getByText('Remise ou remarque').click();
  await page.getByLabel('Remise', { exact: true }).fill('5');
  await settled('45-mobile-achat-saisie');
  await page.getByRole('button', { name: 'Garder en brouillon' }).click();
  await expect(page.getByText(/Ce brouillon ne compte/)).toBeVisible();
  await settled('45-mobile-achat');
  await page.getByRole('button', { name: 'Commander' }).click();
  await page.getByRole('button', { name: 'Ajouter un paiement' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Date')).toHaveValue(today);
  await expectNoOverflow(page);
  await shot(page, '45-mobile-paiement');
  await page.keyboard.press('Escape');
  await breathe(page);
  await page.goto('/purchases');
  await expect(page.getByText('Commandé et reçu')).toBeVisible();
  await settled('45-mobile-achats');

  await page.setViewportSize({ width: 820, height: 1180 });
  await settled('46-tablette-achats');
  await page.getByRole('link', { name: 'Saatçi Toptan' }).click();
  await expect(page.getByRole('heading', { name: 'PUR-0001' })).toBeVisible();
  await settled('46-tablette-achat');
  await page.getByRole('link', { name: 'Modifier' }).click();
  await expect(page.getByLabel('Remise', { exact: true })).toHaveValue('5');
  await settled('46-tablette-achat-saisie');

  await breathe(page);
  await page.evaluate(() => localStorage.setItem('locale', 'ar'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'البضاعة' })).toBeVisible();
  await settled('47-arabe-achat-saisie');
  await page.goto('/purchases');
  await expect(page.getByText('المتبقي للدفع').first()).toBeVisible();
  await settled('47-arabe-achats');

  expect(errors).toEqual([]);
});
