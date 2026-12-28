import { expect, test, type Page } from '@playwright/test';
import {
  breathe,
  choose,
  expectNoOverflow,
  loginAs,
  openAccount,
  prepare,
  ready,
  shot,
  watchErrors,
} from './helpers';

/** Photo de téléphone fabriquée dans la page : 3000 × 2000, plus grande que ce que garde le serveur. */
export async function photoFile(page: Page, colour: string, name = 'photo.jpg') {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.fillStyle = fill;
    context.fillRect(0, 0, 3000, 2000);
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(1500, 1000, 700, 0, 7);
    context.fill();
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1] ?? '';
  }, colour);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') };
}

test('un commerçant prépare sa boutique, ses tarifs et publie un produit', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  await prepare(page);

  // La boutique reprend le nom de l'entreprise et propose une adresse
  await page.getByRole('link', { name: 'Boutique en ligne' }).first().click();
  await page.getByRole('button', { name: 'Créer ma boutique' }).click();
  await expect(page.getByLabel('Nom de la boutique')).toHaveValue('Atelier Belkacem');
  const slug = `atelier-${Date.now()}`;
  await page.getByLabel('Nom de la boutique').fill('Atelier Élégance');
  await expect(page.getByLabel('Adresse web')).toHaveValue('atelier-elegance');
  await page.getByLabel('Adresse web').fill(slug);
  await page.getByLabel('Phrase d’accroche').fill('Montres importées d’Istanbul');
  await page.getByLabel('Téléphone').fill('0550 12 34 56');
  await choose(page.getByLabel('Wilaya'), '16 · Alger');
  await page.getByRole('button', { name: 'Créer la boutique' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Atelier Élégance' })).toBeVisible();
  const missing = page.getByText('Avant de demander l’ouverture, complétez :').locator('..');
  await expect(missing).toContainText('l’adresse');
  await expect(missing).toContainText('au moins une wilaya livrée');
  await expect(page.getByRole('button', { name: 'Demander l’ouverture' })).toBeDisabled();

  await page.getByRole('tab', { name: 'Réglages' }).click();
  await page.getByLabel('Adresse', { exact: true }).fill('12, rue Didouche Mourad');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(missing).not.toContainText('l’adresse');
  await page.getByLabel('Ajouter : Logo').setInputFiles(await photoFile(page, '#0c1e33'));
  await expect(page.getByRole('img', { name: 'Logo' })).toBeVisible();
  await shot(page, 'boutique-reglages', true);

  // Deux wilayas au même tarif, puis toutes les autres
  await page.getByRole('tab', { name: 'Tarifs de livraison' }).click();
  await page.getByLabel('Wilayas', { exact: true }).click();
  const list = page.getByRole('listbox');
  await list.getByText('09 · Blida').click();
  await list.getByText('16 · Alger').click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Tarif (DA)', { exact: true }).fill('400');
  await page.getByLabel('Jours, min.', { exact: true }).fill('1');
  await page.getByLabel('Jours, max.', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Ajouter à la liste' }).click();
  await page.getByRole('button', { name: 'Choisir les 67 wilayas restantes' }).click();
  await page.getByLabel('Tarif (DA)', { exact: true }).fill('800');
  await page.getByRole('button', { name: 'Ajouter à la liste' }).click();
  await expect(page.getByRole('heading', { name: '69 wilayas livrées' })).toBeVisible();
  await page.getByRole('button', { name: 'Ne plus livrer 33 · Illizi' }).click();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Tout est prêt.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '68 wilayas livrées' })).toBeVisible();
  await expect(page.getByLabel('16 · Alger : Tarif (DA)')).toHaveValue('400');
  await shot(page, 'boutique-tarifs');

  await page.getByRole('button', { name: 'Demander l’ouverture' }).click();
  await expect(page.getByText('Votre demande est en cours d’examen.')).toBeVisible();

  // Le produit du catalogue devient une annonce : rien n'est recopié, le prix public est saisi
  await page.getByRole('tab', { name: 'Annonces' }).click();
  await page.getByRole('link', { name: 'Nouvelle annonce' }).first().click();
  await page.getByRole('link', { name: /Montre classique/ }).click();
  await expect(page.getByLabel('Titre')).toHaveValue('Montre classique');
  await page.getByLabel('Titre').fill('Montre classique, bracelet cuir');
  await choose(page.getByLabel('Catégorie'), 'Montres et bijoux');
  await page.getByLabel('Prix (DA)').fill('3 500');
  await page.getByLabel('Prix en promotion (DA)').fill('3 600');
  await page.getByRole('button', { name: 'Enregistrer et mettre en ligne' }).click();
  await expect(page.getByText('doit être plus bas que le prix normal')).toBeVisible();
  await page.getByLabel('Prix en promotion (DA)').fill('2 990');
  await page.getByRole('button', { name: 'Enregistrer et mettre en ligne' }).click();
  await expect(page.getByText('Pour la mettre en ligne, il manque :')).toBeVisible();
  await expect(page.getByText('au moins une photo')).toBeVisible();

  const files = page.getByLabel('Ajouter des photos');
  await files.setInputFiles([
    await photoFile(page, '#7c2d12', 'a.jpg'),
    await photoFile(page, '#134e4a', 'b.jpg'),
  ]);
  await expect(page.getByRole('img', { name: 'Photo 2' })).toBeVisible();
  const second = await page.getByRole('img', { name: 'Photo 2' }).getAttribute('src');
  await page.getByRole('button', { name: 'Avancer Photo 2' }).click();
  await expect(page.getByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', second as string);
  await page.getByRole('button', { name: 'Mettre en ligne', exact: true }).click();
  await expect(page.getByText('En ligne', { exact: true })).toBeVisible();
  await expect(page.getByText('L’annonce est prête, mais votre boutique')).toBeVisible();
  await shot(page, 'annonce-formulaire', true);

  // Vue depuis la fiche du produit et depuis la liste
  await page.getByRole('link', { name: /Montre classique · / }).click();
  await expect(page.getByRole('region', { name: 'Vente en ligne' })).toContainText('En ligne');
  await page.goto('/store?tab=listings');
  await expect(page.getByRole('list', { name: 'Annonces' })).toContainText('Épuisé');
  await shot(page, 'annonces');

  // Les mêmes écrans sur une tablette, puis sur un téléphone en arabe et en sombre
  const annonce = await page.getByRole('link', { name: /bracelet cuir/ }).getAttribute('href');
  const screens = ['/store?tab=settings', '/store?tab=delivery', '/store?tab=listings', annonce];
  await breathe(page, 60);
  await page.setViewportSize({ width: 820, height: 1180 });
  for (const screen of screens) {
    await page.goto(screen as string);
    await ready(page);
    await expectNoOverflow(page);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  for (const [index, screen] of screens.entries()) {
    await breathe(page);
    await page.goto(screen as string);
    await ready(page);
    await expectNoOverflow(page);
    await shot(page, `boutique-ar-${index}`, true);
  }
  expect(errors).toEqual([]);
});

test('le personnel ne peut ni publier ni changer les réglages', async ({ page }) => {
  await loginAs(page, 'staff');
  await page.goto('/store');
  await ready(page);
  await expect(page.getByRole('button', { name: 'Créer ma boutique' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Annonces' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Réglages' })).toHaveCount(0);
  await page.goto('/store/listings/new');
  await expect(page.getByText('Votre rôle ne donne pas accès')).toBeVisible();
});
