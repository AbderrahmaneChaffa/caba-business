import { expect, test } from '@playwright/test';
import { AI_PORT, FakeModel } from './fakeModel';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  loginAs,
  openAccount,
  prepare,
  ready,
  shot,
  watchErrors,
} from './helpers';

// Un seul service simulé pour les deux parcours
test.describe.configure({ mode: 'serial' });
const model = new FakeModel();
test.beforeAll(async () => {
  test.skip(!AI_PORT, 'E2E_AI_PORT absent : la pile essayée n’a pas de service d’IA simulé');
  await model.start();
});
test.afterAll(() => model.stop());

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date());

test('assistant : des phrases aux formulaires, avec une offre sans dictée ni photo', async ({
  page,
  request,
}) => {
  test.setTimeout(360_000);
  const errors = watchErrors(page);
  const field = page.getByLabel('Décrivez l’opération, ou posez une question');
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  const say = async (sentence: string, answer: object) => {
    await breathe(page);
    await menu.getByRole('link', { name: 'Assistant' }).click();
    await field.fill(model.on(sentence, answer));
    await page.getByRole('button', { name: 'Préparer' }).click();
  };
  await openAccount(page, request);
  await prepare(page);

  await breathe(page);
  await menu.getByRole('link', { name: 'Assistant' }).click();
  await expect(page.getByText(/ne comprend pas le bouton Dicter/)).toBeVisible();
  await expect(page.getByText(/ne comprend pas la lecture des photos/)).toBeVisible();
  await expect(page.getByText('Personne n’a utilisé l’assistant ce mois-ci.')).toBeVisible();
  await shot(page, '130-assistant-starter', true);

  // Achat : fournisseur, voyage et produit retrouvés malgré l'orthographe
  await say('Dix cartons de montres classiques à 10 euros le carton chez saatci, Istanbul', {
    kind: 'purchase',
    date: today,
    party: 'saatci',
    trip: 'istambul',
    currency: 'EUR',
    items: [
      { name: 'montres classiques', quantity: '10', unit: 'ctn', price: '10', price_for: 'unit' },
      { name: 'Bracelet cuir', quantity: '3', unit: 'pcs', price: '2', price_for: 'unit' },
    ],
  });
  await expect(page.getByRole('region', { name: 'Prérempli par l’assistant' })).toBeVisible();
  await expect(
    page.getByLabel('Fournisseur', { exact: true }).locator('option:checked')
  ).toHaveText('Saatçi Toptan (SUP-0001)');
  await expect(page.getByLabel('Voyage').locator('option:checked')).toContainText('Istanbul');
  await expect(page.getByRole('combobox', { name: 'Produit 1' })).toHaveValue(/Montre classique/);
  await expect(page.getByText('400 pcs')).toBeVisible();
  await expect(page.getByText('Aucune fiche ne ressemble à « Bracelet cuir ».')).toBeVisible();
  await shot(page, '131-achat-prerempli', true);

  // Le produit inconnu se crée sur place
  await page.getByRole('button', { name: 'Créer « Bracelet cuir »' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Bracelet cuir');
  await shot(page, '139-produit-sur-place');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('combobox', { name: 'Produit 2' })).toHaveValue(/Bracelet cuir/);
  await expect(page.getByLabel('Quantité').nth(1)).toHaveValue('3');
  await expect(
    page.getByLabel('Unité', { exact: true }).nth(1).locator('option:checked')
  ).toHaveText('Pièce');
  // Le total des lignes, puis le total de l’achat : aucun frais n’a été dit.
  await expect(page.getByText('106 EUR', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/PUR-0001|Saatçi Toptan/);
  await expect(page.getByText(/^26\s500 DA$/).first()).toBeVisible();

  // Vente à un inconnu, à crédit
  await say('Karim prend 5 montres à 900 dinars, il paie plus tard', {
    kind: 'sale',
    party: 'Karim',
    currency: 'DZD',
    paid: 'nothing',
    items: [{ name: 'montre', quantity: '5', unit: 'pcs', price: '900', price_for: 'unit' }],
  });
  await expect(page.getByLabel('Il paiera plus tard')).toBeChecked();
  await page.getByRole('button', { name: 'Nouveau client' }).click();
  await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Karim');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByLabel('Client', { exact: true }).locator('option:checked')).toContainText(
    'Karim'
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoOverflow(page);
  await shot(page, '132-vente-preremplie-mobile', true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Garder en brouillon' }).click();
  await expect(page.getByRole('region', { name: 'Paiements' })).toBeVisible();
  await expect(page.getByText('Brouillon', { exact: true })).toBeVisible();

  // Questions : les chiffres viennent de l'application
  await say('Combien ai-je dépensé ce mois-ci ?', { kind: 'question', topic: 'expenses' });
  await expect(page.getByRole('region', { name: 'Dépenses' })).toContainText('0 DA');
  await say('Le voyage d’Istanbul est-il rentable ?', {
    kind: 'question',
    topic: 'trip_result',
    subject: 'Istanbul',
  });
  await expect(page.getByRole('region', { name: 'Rentabilité' })).toContainText(/26\s500 DA/);
  await shot(page, '133-question-voyage', true);
  await say('Bonjour', { kind: 'other' });
  await expect(page.getByText(/Aucune opération n’a été reconnue/)).toBeVisible();
  await expect(page.getByText('5 demandes')).toBeVisible();

  // Rien de l'espace ne part avec la phrase
  const sent = JSON.stringify(model.asked);
  for (const secret of ['Saatçi Toptan', 'SUP-0001', 'Montre classique', 'Atelier Belkacem'])
    expect(sent).not.toContain(secret);

  // Service en panne : la saisie à la main reste à portée
  model.isDown = true;
  await page.getByRole('button', { name: 'Préparer' }).click();
  await expect(page.getByRole('alert')).toContainText('L’assistant n’a pas répondu');
  await expect(page.getByRole('link', { name: 'Nouvel achat' })).toBeVisible();
  model.isDown = false;
  expect(errors.filter((error) => !error.startsWith('503'))).toEqual([]);
});

test('assistant : la photo et le PDF d’une facture, et le micro autorisé', async ({
  page,
  context,
}) => {
  test.skip(
    !demoAccounts.has('manager'),
    'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »'
  );
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await loginAs(page, 'manager');

  // Une vraie facture PDF, dessinée par le navigateur
  const number = `F-${Date.now()}`;
  const paper = await context.newPage();
  await paper.setContent(`<h1>GUANGZHOU TEST CO</h1><p>Invoice ${number}</p>
    <table border="1" cellpadding="8"><tr><td>Classic watch</td><td>12 pcs</td><td>3.00 USD</td></tr></table>
    <p>TOTAL 40.00 USD</p>`);
  const pdf = await paper.pdf({ format: 'A4' });
  const photo = await paper.screenshot({ type: 'jpeg' });
  await paper.close();
  model.document = {
    date: today,
    party: `Guangzhou ${number}`,
    currency: 'USD',
    exchange_rate: '230',
    invoice_number: number,
    items: [{ name: 'montre', quantity: '12', unit: 'pcs', price: '3', price_for: 'unit' }],
    total: '40',
  };

  await page.goto('/assistant');
  await ready(page);
  const entry = page.getByRole('form', { name: 'Photo ou PDF' });
  const choose = (files: Parameters<ReturnType<typeof entry.getByLabel>['setInputFiles']>[0]) =>
    entry.getByLabel('Prendre ou choisir une photo').setInputFiles(files);
  const file = { name: `${number}.pdf`, mimeType: 'application/pdf', buffer: pdf };
  await choose({ name: 'abime.pdf', mimeType: 'application/pdf', buffer: Buffer.from('abîmé') });
  await expect(entry.getByText(/Ce fichier ne peut pas être ouvert/)).toBeVisible();
  await choose(file);
  await expect(entry.getByAltText('Page 1')).toBeVisible();
  await shot(page, '134-pdf-choisi', true);
  await entry.getByRole('button', { name: 'Préparer' }).click();

  await expect(page.getByRole('region', { name: 'Prérempli par l’assistant' })).toContainText(
    'Le total annoncé est 40, mais les lignes font 36.'
  );
  const [image = ''] = model.images();
  expect(image).toMatch(/^data:image\/jpeg;base64,/);
  // Une page A4 rendue en 2 000 points de haut, et pas une page blanche
  expect(image.length).toBeGreaterThan(30_000);
  await expect(page.getByLabel('Numéro de facture du fournisseur')).toHaveValue(number);
  await page.getByRole('button', { name: `Créer « Guangzhou ${number} »` }).click();
  await expect(
    page.getByLabel('Fournisseur', { exact: true }).locator('option:checked')
  ).toContainText(`Guangzhou ${number}`);
  await shot(page, '135-facture-verifiee', true);
  // Un produit ambigu est choisi par la personne, un produit sûr l'est déjà
  const product = page.getByRole('combobox', { name: 'Produit 1' });
  if (!(await product.inputValue())) {
    await page.getByRole('group', { name: 'Fiches possibles' }).getByRole('button').first().click();
  }
  await expect(product).not.toHaveValue('');
  await page.getByRole('button', { name: 'Garder en brouillon' }).click();
  const documents = page.getByRole('region', { name: 'Pièces jointes' });
  await expect(documents).toContainText(`${number}.pdf`);
  const code =
    (await page
      .getByText(/^PUR-\d+$/)
      .first()
      .textContent()) ?? '';

  // Le même fichier est reconnu, puis une photo passe par le même chemin
  await breathe(page);
  await page.goto('/assistant');
  await choose(file);
  await entry.getByRole('button', { name: 'Préparer' }).click();
  await expect(page.getByText(`Ce fichier est déjà joint à ${code}.`)).toBeVisible();
  await page.goto('/assistant');
  await choose([
    { name: '1.jpg', mimeType: 'image/jpeg', buffer: photo },
    { name: '2.jpg', mimeType: 'image/jpeg', buffer: photo },
  ]);
  await expect(entry.getByAltText('Page 2')).toBeVisible();
  await entry.getByLabel('Reçu ou facture d’une dépense').check();
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoOverflow(page);
  await shot(page, '136-assistant-mobile', true);
  await page.setViewportSize({ width: 820, height: 1180 });
  await shot(page, '137-assistant-tablette', true);
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.reload();
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '138-assistant-arabe-sombre', true);

  // L'en-tête de sécurité laisse le micro à l'application, et à elle seule
  const headers = (await page.request.get('/')).headers();
  expect(headers['permissions-policy']).toContain('microphone=(self)');
  expect(errors).toEqual([]);
});
