import { expect, test, type Page } from '@playwright/test';
import {
  PASSWORD,
  breathe,
  expectNoOverflow,
  login,
  openAccount,
  prepare,
  ready,
  shot,
  watchErrors,
} from './helpers';

const OFFLINE = 'Hors connexion.';
/** Une saisie de la page « Hors connexion ». */
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

async function fillExpense(page: Page, amount: string, vendor: string) {
  await page.getByLabel('Catégorie').selectOption({ label: 'Transport et expédition' });
  await page.getByLabel('Montant', { exact: true }).fill(amount);
  await page.getByLabel('Payé à').fill(vendor);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
}

test('application rouverte sans connexion : un achat et une dépense, chacun enregistré une seule fois', async ({
  page,
  request,
  context,
}) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  const email = await openAccount(page, request);
  await prepare(page);
  await breathe(page);

  // Un appareil personnel : la session, puis les listes, y restent
  await page.getByRole('button', { name: /Amina Belkacem/ }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await page.getByLabel('Se souvenir de moi').check();
  await login(page, email, PASSWORD);
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();
  await page.goto('/offline');
  await expect(page.getByText(/Cet appareil est prêt/)).toBeVisible();
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));

  // Avion, cave, zone sans réseau : l'application s'ouvre quand même
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(page.getByText(/Cet appareil est prêt/)).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByText(/Cette page a besoin d’une connexion/)).toBeVisible();

  await page.goto('/expenses/new');
  await expect(page.getByText(/la répartition habituelle/)).toHaveCount(0);
  await page.getByLabel('Voyage').selectOption({ label: 'Istanbul (TRP-0001)' });
  await expect(page.getByText(/la répartition habituelle/)).toBeVisible();
  await fillExpense(page, '40', 'Taxi aéroport');
  await expect(page.getByRole('heading', { name: 'Hors connexion', level: 1 })).toBeVisible();
  await expect(card(page, 'Taxi aéroport')).toContainText('En attente');

  await page.getByRole('link', { name: 'Nouvel achat' }).click();
  await page
    .getByLabel('Fournisseur', { exact: true })
    .selectOption({ label: 'Saatçi Toptan (SUP-0001)' });
  await page.getByLabel('Voyage').selectOption({ label: 'Istanbul (TRP-0001)' });
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('10');
  await page.getByLabel('Prix (EUR)').fill('10');
  await expect(page.getByText(/le taux connu à cette date sera appliqué/)).toBeVisible();
  await shot(page, '90-achat-hors-connexion', true);
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(card(page, 'Achat · Saatçi Toptan')).toContainText('100 EUR');

  // Fermer l'application ne perd rien
  await page.reload();
  await expect(page.getByText('2 saisies à envoyer')).toBeVisible();
  await expect(card(page, 'Taxi aéroport')).toContainText('En attente');
  await shot(page, '91-hors-connexion', true);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoOverflow(page);
  await shot(page, '92-hors-connexion-telephone', true);
  await page.setViewportSize({ width: 1280, height: 800 });

  await context.setOffline(false);
  await expect(page.getByText('2 saisies enregistrées sur le serveur.')).toBeVisible();
  await expect(card(page, 'Taxi aéroport')).toContainText('Enregistrée');
  await shot(page, '93-synchronisation', true);
  await page.getByRole('link', { name: 'Ouvrir EXP-0001' }).click();
  await expect(page.getByRole('heading', { name: 'Taxi aéroport' })).toBeVisible();

  // Rechargée plusieurs fois, l'application n'envoie rien de plus
  await page.goto('/expenses');
  await ready(page);
  await expect(page.getByRole('row')).toHaveCount(2);
  await breathe(page);
  await page.goto('/purchases');
  await ready(page);
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('row', { name: /PUR-0001/ })).toContainText(/25\s000 DA/);
  expect(errors).toEqual([]);
});

test('réponse perdue après l’enregistrement : l’opération renvoyée ne compte qu’une fois', async ({
  browser,
  request,
}) => {
  test.setTimeout(240_000);
  // Sans service worker, dont Playwright n'intercepte pas les demandes
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await openAccount(page, request);

  let received = 0;
  await page.route('**/expenses', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    received += 1;
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    // Le serveur a enregistré ; le téléphone ne le saura pas
    if (received === 1) return route.abort('connectionreset');
    return route.fulfill({ response });
  });
  await page.goto('/expenses/new');
  await fillExpense(page, '1500', 'Transitaire');

  await expect(page.getByRole('heading', { name: 'Hors connexion', level: 1 })).toBeVisible();
  await expect(card(page, 'Transitaire')).toContainText('Enregistrée');
  expect(received).toBe(2);
  await page.goto('/expenses');
  await ready(page);
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('row', { name: /Transitaire/ })).toBeVisible();
  await context.close();
});
