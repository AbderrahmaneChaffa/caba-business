import { expect, test } from '@playwright/test';
import { breathe, expectNoOverflow, openAccount, shot, watchErrors } from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC',
  'base64'
);

test('voyage : budget, change à 250, surcoût de 4,17 %, pièce jointe et annulation', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });

  // Taux officiel du jour, pour mesurer le surcoût
  await menu.getByRole('link', { name: 'Taux de change' }).click();
  await page.getByRole('button', { name: 'Ajouter un taux' }).click();
  await page.getByRole('dialog').getByLabel('Devise').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Taux : 1 EUR en dinars').fill('240');
  await page.getByRole('dialog').getByLabel('Type de taux').selectOption('official');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('1 EUR = 240 DA')).toBeVisible();

  // Voyage avec budget
  await menu.getByRole('link', { name: 'Voyages' }).click();
  await expect(page.getByText('Aucun voyage')).toBeVisible();
  await shot(page, '30-voyages-vide');
  await page.getByRole('link', { name: 'Nouveau voyage' }).first().click();
  await page.getByLabel('Nom', { exact: true }).fill('Istanbul, décembre');
  await page.getByLabel('Pays').selectOption('TR');
  await page.getByLabel('Ville', { exact: true }).fill('Istanbul');
  await page.getByLabel('Départ', { exact: true }).fill('2026-12-20');
  await page.getByLabel('Retour', { exact: true }).fill('2026-12-10');
  await page.getByLabel('Devise principale').selectOption({ label: 'EUR · euro' });
  await page.getByLabel('Budget total (DA)').fill('900 000');
  await page.getByRole('button', { name: 'Ajouter une catégorie' }).click();
  await page
    .getByLabel('Catégorie', { exact: true })
    .selectOption({ label: 'Voyage et hébergement' });
  await page.getByLabel('Montant (DA)').fill('150 000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Le retour ne peut pas précéder le départ.')).toBeVisible();
  await page.getByLabel('Retour', { exact: true }).fill('2026-12-28');
  await shot(page, '31-voyage-saisie', true);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul, décembre' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Budget' })).toContainText(/750\s000 DA/);
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await expect(page.getByRole('button', { name: 'Terminer' })).toBeVisible();

  // 25 000 DA pour 100 EUR
  const rates = page.getByRole('region', { name: 'Change et taux' });
  await rates.getByRole('button', { name: 'Nouvelle opération' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant remis').fill('25 000');
  await dialog.getByLabel('Montant reçu').fill('100');
  await expect(dialog.getByText('Taux obtenu : 1 EUR = 250 DA')).toBeVisible();
  await expect(dialog.getByText(/Vide : 240 DA/)).toBeVisible();
  await expect(dialog.getByLabel('Voyage')).toHaveValue(/.+/);
  await shot(page, '32-change-saisie');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(rates).toContainText('100 EUR');
  await expect(rates).toContainText(/\+1\s000 DA \(\+4,17 %\)/);

  // Taux fixé pour ce voyage seulement
  await rates.getByRole('button', { name: 'Fixer un taux' }).click();
  await dialog.getByLabel('Devise').selectOption({ label: 'USD · dollar des États-Unis' });
  await dialog.getByLabel('Taux : 1 USD en dinars').fill('230');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(rates).toContainText('1 USD = 230 DA');

  // Pièce jointe : envoi, ouverture, suppression
  await page.getByLabel('Type de document').selectOption({ label: 'Reçu' });
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'Billet d’avion.png', mimeType: 'image/png', buffer: PNG });
  const attached = page.getByRole('button', { name: 'Ouvrir Billet d’avion.png' });
  await expect(attached).toBeVisible();
  const opened = page.waitForResponse((response) => response.url().endsWith('/file'));
  await attached.click();
  expect((await opened).headers()['content-type']).toBe('image/png');
  await shot(page, '33-voyage', true);
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'faux.png', mimeType: 'image/png', buffer: Buffer.from('<html>') });
  await expect(page.getByText(/doit être une image/)).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer Billet d’avion.png' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText('Aucun fichier.')).toBeVisible();

  // Carnet de change : une autre opération, puis son annulation
  await breathe(page);
  await menu.getByRole('link', { name: 'Opérations de change' }).click();
  await expect(page.getByText('EXC-0001')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle opération' }).click();
  await dialog.getByLabel('Montant remis').fill('60');
  await dialog.getByLabel('Devise remise').selectOption({ label: 'EUR · euro' });
  await dialog.getByLabel('Montant reçu').fill('3000');
  await dialog.getByLabel('Devise reçue').selectOption({ label: 'TRY · livre turque' });
  await dialog.getByLabel('Voyage').selectOption({ index: 1 });
  await expect(dialog.getByText('Taux obtenu : 1 TRY = 5 DA')).toBeVisible();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('region', { name: 'Par devise' })).toContainText(/3\s000 TRY/);
  await shot(page, '34-carnet', true);
  await page.getByRole('button', { name: 'Annuler l’opération EXC-0002' }).click();
  await dialog.getByLabel('Motif').fill('Saisie en double');
  await dialog.getByRole('button', { name: 'Annuler l’opération' }).click();
  await expect(page.getByText(/Annulée par Amina Belkacem : Saisie en double/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Par devise' })).not.toContainText('TRY');

  await breathe(page);
  // Un voyage utilisé ne se supprime pas ; annulé, il se ferme aux opérations
  await menu.getByRole('link', { name: 'Voyages' }).click();
  await shot(page, '35-voyages');
  await page.getByRole('link', { name: 'Istanbul, décembre' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText(/déjà utilisé/)).toBeVisible();
  await page.getByRole('button', { name: 'Annuler le voyage' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler le voyage' }).click();
  await expect(page.getByText(/n’accepte plus d’opération/)).toBeVisible();
  await expect(rates.getByRole('button', { name: 'Nouvelle opération' })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('voyages et carnet sur téléphone, tablette et en arabe', async ({ page, request }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openAccount(page, request);
  const settled = async (name: string, heading: string) => {
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await expectNoOverflow(page);
    await shot(page, name, true);
  };

  await page.goto('/trips/new');
  await page.getByLabel('Nom', { exact: true }).fill('Dubaï');
  await page.getByLabel('Pays').selectOption('AE');
  await page.getByLabel('Départ', { exact: true }).fill('2026-12-20');
  await page.getByLabel('Devise principale').selectOption({ label: 'USD · dollar des États-Unis' });
  await page.getByLabel('Budget total (DA)').fill('500 000');
  await settled('36-mobile-voyage-saisie', 'Nouveau voyage');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Dubaï' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle opération' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant remis').fill('23 000');
  await dialog.getByLabel('Montant reçu').fill('100');
  await dialog.getByLabel('Devise reçue').selectOption({ label: 'USD · dollar des États-Unis' });
  await expect(dialog.getByText('Taux obtenu : 1 USD = 230 DA')).toBeVisible();
  await expect(dialog.getByLabel('Voyage').locator('option:checked')).toHaveText(
    'Dubaï (TRP-0001)'
  );
  await expectNoOverflow(page);
  await shot(page, '36-mobile-change-saisie');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('region', { name: 'Change et taux' })).toContainText('100 USD');
  await settled('36-mobile-voyage', 'Dubaï');
  await page.goto('/currency-exchange');
  await expect(page.getByText('EXC-0001')).toBeVisible();
  await settled('36-mobile-carnet', 'Opérations de change');

  await page.setViewportSize({ width: 820, height: 1180 });
  await settled('37-tablette-carnet', 'Opérations de change');
  await page.goto('/trips');
  await expect(page.getByRole('link', { name: 'Dubaï' })).toBeVisible();
  await settled('37-tablette-voyages', 'Voyages');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('locale', 'ar'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await settled('38-arabe-voyages', 'السفرات');
  await page.getByRole('link', { name: 'Dubaï' }).click();
  await expect(page.getByRole('heading', { name: 'الميزانية' })).toBeVisible();
  await settled('38-arabe-voyage', 'Dubaï');

  expect(errors).toEqual([]);
});
