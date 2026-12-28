import { expect, test } from '@playwright/test';
import { breathe, expectNoOverflow, openAccount, shot, watchErrors } from './helpers';

test('fournisseur, taux, produit au carton, puis prix à la pièce', async ({ page, request }) => {
  test.setTimeout(210_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });

  // Unité et catégorie propres à l'entreprise
  await menu.getByRole('link', { name: 'Données de base' }).click();
  await expect(page.getByText('Pièce (pcs)')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter une unité' }).click();
  await page.getByRole('dialog').getByLabel('Nom').fill('Palette');
  await page.getByRole('dialog').getByLabel('Symbole').fill('pal');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Palette (pal)')).toBeVisible();
  await shot(page, '20-unites', true);
  await page.getByRole('tab', { name: 'Catégories de produits' }).click();
  await page.getByRole('button', { name: 'Ajouter une catégorie' }).click();
  await page.getByRole('dialog').getByLabel('Nom').fill('Montres');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('aucun produit')).toBeVisible();

  // Fournisseur avec un contact
  await menu.getByRole('link', { name: 'Fournisseurs' }).click();
  await expect(page.getByText('Aucun fournisseur')).toBeVisible();
  await shot(page, '21-fournisseurs-vide');
  await page.getByRole('link', { name: 'Nouveau fournisseur' }).first().click();
  await page.getByLabel('Nom', { exact: true }).fill('Yiwu Trading');
  await page.getByLabel('Pays').selectOption('CN');
  await page.getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByRole('button', { name: 'Ajouter un contact' }).click();
  await page.getByLabel('Nom du contact').fill('Li Wei');
  await page.getByLabel('WhatsApp').fill('+86 138 0000 0000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Yiwu Trading' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Contacts' })).toContainText('Li Wei');
  await expect(page.getByRole('region', { name: 'Conditions d’achat' })).toContainText('EUR');

  // Modification, archivage, réactivation
  await page.getByRole('link', { name: 'Modifier' }).click();
  await expect(page.getByLabel('Nom du contact')).toHaveValue('Li Wei');
  await page.getByLabel('Ville').fill('Yiwu');
  await page.getByRole('button', { name: 'Ajouter un contact' }).click();
  await page.getByLabel('Nom du contact').nth(1).fill('Chen Jing');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Yiwu, Chine')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Contacts' })).toContainText('Chen Jing');
  await expect(page.getByText('Aucun produit ne lui est rattaché.')).toBeVisible();
  await shot(page, '22-fournisseur', true);
  await page.getByRole('button', { name: 'Archiver' }).click();
  await expect(page.getByRole('button', { name: 'Réactiver' })).toBeVisible();
  await page.getByRole('button', { name: 'Réactiver' }).click();
  await expect(page.getByRole('button', { name: 'Archiver' })).toBeVisible();

  // Taux payé et taux officiel du même jour
  await menu.getByRole('link', { name: 'Taux de change' }).click();
  await page.getByRole('button', { name: 'Saisir le taux EUR' }).click();
  await page.getByLabel('Taux : 1 EUR en dinars').fill('250');
  await shot(page, '23-saisie-taux');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('1 EUR = 250 DA')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter un taux' }).click();
  await page.getByRole('dialog').getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Taux : 1 EUR en dinars').fill('240');
  await page.getByRole('dialog').getByLabel('Type de taux').selectOption('official');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Officiel : 240 DA, écart +4,17 %')).toBeVisible();
  await page.getByLabel('Montant').fill('100');
  await page.getByLabel('De', { exact: true }).selectOption({ label: 'EUR' });
  await page.getByLabel('Vers').selectOption({ label: 'DZD' });
  await page.getByRole('button', { name: 'Convertir' }).click();
  await expect(page.getByText(/^25\s000 DZD$/)).toBeVisible();
  await shot(page, '24-taux', true);

  // Un taux d'une date passée ne remplace pas celui d'aujourd'hui
  await page.getByRole('button', { name: 'Ajouter un taux' }).click();
  await page.getByRole('dialog').getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Taux : 1 EUR en dinars').fill('245');
  await page.getByRole('dialog').getByLabel('Date').fill('2026-01-10');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  const current = page.getByRole('region', { name: 'Taux en vigueur' });
  await expect(page.getByText('1 EUR = 245 DA')).toBeVisible();
  await expect(current).toContainText('250 DA');
  await page.getByLabel('À la date du').fill('2026-02-01');
  await expect(current).toContainText('245 DA');
  await expect(current).not.toContainText('250 DA');
  await page.getByLabel('Au', { exact: true }).fill('2026-06-30');
  await expect(page.getByText('1 EUR = 250 DA')).toHaveCount(0);
  await expect(page.getByText('1 EUR = 245 DA')).toBeVisible();
  await shot(page, '24b-taux-date', true);

  // Produit acheté par cartons de 40, créé depuis la fiche de son fournisseur
  await breathe(page);
  await menu.getByRole('link', { name: 'Fournisseurs' }).click();
  await page.getByRole('link', { name: 'Yiwu Trading' }).click();
  await page.getByRole('link', { name: 'Nouveau produit' }).click();
  await expect(page.getByLabel('Fournisseur habituel')).toHaveValue(/.+/);
  await page.getByLabel('Nom', { exact: true }).fill('Montre');
  await page.getByLabel('Catégorie').selectOption({ label: 'Montres' });
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await page.getByLabel('Conditionnement', { exact: true }).selectOption({ label: 'Carton (ctn)' });
  await page.getByLabel('Contenu (Pièce)').fill('40');
  await page.getByLabel('Unité d’achat habituelle').selectOption({ label: 'Carton (ctn)' });
  await page.getByRole('button', { name: 'Ajouter une variante' }).click();
  await page.getByLabel('Nom de la variante').fill('Rouge');
  await shot(page, '25a-produit-saisie', true);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Montre', exact: true })).toBeVisible();

  // 10 cartons pour 100 EUR : 400 pièces, 10 EUR le carton, 0,25 EUR et 62,50 DA la pièce
  await page.getByLabel('Quantité achetée').fill('10');
  await page.getByLabel('Montant total').fill('100');
  await page.getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByRole('button', { name: 'Calculer' }).click();
  await expect(page.getByText('400 pcs')).toBeVisible();
  await expect(page.getByRole('row', { name: /Par Carton/ })).toContainText('10 EUR');
  await expect(page.getByRole('row', { name: /Par Pièce/ })).toContainText('0,25 EUR');
  await expect(page.getByRole('row', { name: /Par Pièce/ })).toContainText('62,5 DA');
  await shot(page, '25-produit', true);

  // La liste, sa recherche et le retour depuis une fiche
  await breathe(page);
  await menu.getByRole('link', { name: 'Produits' }).click();
  await expect(page.getByText('1 Carton = 40 pcs')).toBeVisible();
  await shot(page, '26-produits');
  await page.getByRole('searchbox').fill('introuvable');
  await expect(page.getByText('Aucun résultat')).toBeVisible();
  await page.getByRole('searchbox').fill('mont');
  await expect(page).toHaveURL(/search=mont/);
  await page.getByRole('link', { name: 'Montre' }).click();
  await expect(page.getByRole('region', { name: 'Unités et conditionnements' })).toContainText(
    '1 Carton = 40 Pièce (pcs)'
  );
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('mont');

  expect(errors).toEqual([]);
});

// Compte séparé : chaque personne est limitée à 120 requêtes par minute
test('catalogue saisi au téléphone, puis en arabe et en thème sombre', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openAccount(page, request);
  const settled = async (name: string) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectNoOverflow(page);
    await shot(page, name, true);
  };

  await page.goto('/exchange-rates');
  await page.getByRole('button', { name: 'Saisir le taux EUR' }).click();
  await page.getByLabel('Taux : 1 EUR en dinars').fill('250');
  await expectNoOverflow(page);
  await shot(page, '30-mobile-saisie-taux');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('1 EUR = 250 DA')).toBeVisible();
  await settled('31-mobile-taux');

  await page.goto('/products/new');
  await page.getByLabel('Nom', { exact: true }).fill('Montre');
  await page.getByLabel('Nom en arabe').fill('ساعة');
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await page.getByLabel('Conditionnement', { exact: true }).selectOption({ label: 'Carton (ctn)' });
  await page.getByLabel('Contenu (Pièce)').fill('40');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Montre', exact: true })).toBeVisible();
  await page.getByLabel('Quantité achetée').fill('10');
  await page.getByLabel('Unité', { exact: true }).selectOption({ label: 'Carton (ctn)' });
  await page.getByLabel('Montant total').fill('100');
  await page.getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByRole('button', { name: 'Calculer' }).click();
  await expect(page.getByRole('row', { name: /Par Pièce/ })).toContainText('0,25 EUR');
  await settled('32-mobile-produit');
  await page.getByRole('link', { name: 'Produits' }).click();
  await expect(page.getByRole('link', { name: 'Montre' })).toBeVisible();
  await settled('33-mobile-produits');
  await page.goto('/reference?tab=currencies');
  await settled('34-mobile-devises');

  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.goto('/products');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('link', { name: 'ساعة' })).toBeVisible();
  await settled('35-mobile-produits-arabe');
  await page.getByRole('link', { name: 'ساعة' }).click();
  await expect(page.getByRole('heading', { name: 'ساعة', exact: true })).toBeVisible();
  await expect(page.getByText(/^1 كرتون =/)).toContainText('40');
  await settled('36-mobile-produit-arabe');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/exchange-rates');
  await settled('37-taux-arabe');

  expect(errors).toEqual([]);
});

test('une entreprise ne voit ni ne modifie les fiches d’une autre', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(150_000);
  await openAccount(page, request);
  await page.goto('/suppliers/new');
  await page.getByLabel('Nom', { exact: true }).fill('Fournisseur confidentiel');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Fournisseur confidentiel' })).toBeVisible();
  const supplier = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Nouveau produit' }).click();
  await page.getByLabel('Nom', { exact: true }).fill('Produit confidentiel');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Produit confidentiel' })).toBeVisible();
  const product = new URL(page.url()).pathname;

  const context = await browser.newContext();
  const other = await context.newPage();
  await openAccount(other, request);
  for (const path of [supplier, `${supplier}/edit`, product, `${product}/edit`]) {
    await other.goto(path);
    await expect(other.getByText('Cet élément n’existe pas ou a été supprimé.')).toBeVisible();
    await expect(other.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  }
  await other.goto('/suppliers');
  await expect(other.getByText('Aucun fournisseur')).toBeVisible();
  await other.goto('/products');
  await expect(other.getByText('Aucun produit')).toBeVisible();
  await expect(other.getByText(/confidentiel/)).toHaveCount(0);
  await context.close();

  // Sa propriétaire supprime ses fiches, le produit d'abord : le fournisseur lui sert encore
  const remove = async () => {
    await page.getByRole('button', { name: 'Supprimer' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
  };
  await page.getByRole('link', { name: 'Fournisseur confidentiel' }).click();
  await remove();
  await expect(page.getByText(/Vous pouvez l’archiver/)).toBeVisible();
  await page.getByRole('link', { name: 'Produit confidentiel' }).click();
  await remove();
  await expect(page.getByText('Aucun produit')).toBeVisible();
  await page.goto(supplier);
  await remove();
  await expect(page).toHaveURL(/\/suppliers$/);
  await expect(page.getByText('Aucun fournisseur')).toBeVisible();
});
