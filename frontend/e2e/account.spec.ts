import { expect, test } from '@playwright/test';
import {
  PASSWORD,
  addToCart,
  choose,
  demoAccounts,
  expectNoOverflow,
  login,
  mailedLink,
  newEmail,
  newPhone,
  order,
  ready,
  shot,
  watchErrors,
} from './helpers';

/** Compte d'un acheteur, sur la boutique de démonstration. Demande que Caba Market soit ouvert. */

test('une commande sans compte suit l’acheteur qui en crée un, puis le compte remplit la suivante', async ({
  page,
  browser,
  request,
}) => {
  test.skip(!demoAccounts.size, 'E2E_DEMO_FILE absent');
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const email = newEmail();

  // Commander d'abord, sans compte
  await addToCart(page, /Montre classique/);
  await page.getByRole('link', { name: 'Voir le panier' }).click();
  await choose(page.getByLabel('Livraison dans la wilaya'), '16');
  await page.getByRole('link', { name: 'Commander' }).click();
  await expect(page.getByText('Vous avez déjà un compte ?')).toBeVisible();
  const number = await order(page, newPhone());
  await shot(page, 'compte-proposer', true);

  // Le compte créé ici retrouve cette commande
  await page.getByRole('link', { name: 'Créer un compte' }).click();
  await expect(page).toHaveURL(/\/market\/register$/);
  await expect(page.getByLabel('Nom de l’entreprise')).toHaveCount(0);
  await page.getByLabel('Nom complet').fill('Yacine Haddad');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmez le mot de passe').fill(PASSWORD);
  await shot(page, 'compte-inscription', true);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('heading', { name: 'Votre commande est envoyée' })).toBeVisible();
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Mes commandes' }).click();

  // L'adresse e-mail doit être confirmée avant de lire l'historique
  await expect(page.getByRole('heading', { name: 'Confirmez votre adresse e-mail' })).toBeVisible();
  await expect(page).toHaveURL(/\/market\/verify-email$/);
  await page.goto(await mailedLink(request, email, /https?:\/\/\S+\/market\/verify-email\?\S+/));
  await expect(page.getByRole('heading', { name: 'Adresse confirmée' })).toBeVisible();
  await main.getByRole('link', { name: 'Mon compte' }).click();
  const row = page.getByRole('list', { name: 'Mes commandes' }).getByRole('listitem');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(number);
  await shot(page, 'compte-commandes');

  // Une adresse enregistrée remplit la commande suivante
  await page.getByRole('tab', { name: 'Mes adresses' }).click();
  await page.getByRole('button', { name: 'Ajouter une adresse' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de cette adresse (facultatif)').fill('Bureau');
  await dialog.getByLabel('Téléphone').fill(newPhone());
  await choose(dialog.getByLabel('Wilaya'), '31');
  await dialog.getByLabel('Commune').fill('Es Senia');
  await dialog.getByLabel('Adresse', { exact: true }).fill('8, boulevard Front de Mer');
  await shot(page, 'compte-adresse-saisie');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Adresse habituelle')).toBeVisible();
  await shot(page, 'compte-adresses');

  await addToCart(page, /Montre classique/);
  await page.goto('/market/checkout');
  await choose(page.getByLabel('Adresse enregistrée'), 'Bureau, 8, boulevard Front de Mer, Oran');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue(
    '8, boulevard Front de Mer'
  );
  await expect(page.getByRole('region', { name: 'Récapitulatif' })).toContainText(/1.390 DA/);
  await shot(page, 'compte-commander', true);
  await page.getByRole('button', { name: 'Confirmer la commande' }).click();
  await expect(page.getByRole('heading', { name: 'Votre commande est envoyée' })).toBeVisible();
  await main.getByRole('link', { name: 'Mes commandes' }).click();
  await expect(row).toHaveCount(2);

  // Un tel compte n'a pas d'espace de travail ; déconnecté, plus rien de lui ne reste à l'écran
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/market\/account$/);
  await page.getByRole('tab', { name: 'Mon profil' }).click();
  await ready(page);
  await shot(page, 'compte-profil', true);
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/market\/login$/);
  await expect(page.getByText(number)).toHaveCount(0);

  // Un autre navigateur, le même compte, depuis la connexion des commerçants
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const phone = await context.newPage();
  const phoneErrors = watchErrors(phone);
  await phone.goto('/login');
  await login(phone, email);
  await expect(
    phone.getByRole('list', { name: 'Mes commandes' }).getByRole('listitem')
  ).toHaveCount(2);
  await phone.getByRole('button', { name: /Langue/ }).click();
  await phone.getByRole('menuitemradio', { name: 'العربية' }).click();
  for (const [tab, name] of [
    ['طلباتي', 'commandes'],
    ['عناويني', 'adresses'],
    ['ملفي الشخصي', 'profil'],
  ] as const) {
    await phone.getByRole('tab', { name: tab }).click();
    await ready(phone);
    await expectNoOverflow(phone);
    await shot(phone, `compte-${name}-ar`, true);
  }
  await context.close();
  expect([...errors, ...phoneErrors]).toEqual([]);
});

test('un compte ne voit jamais les commandes ni les adresses d’un autre', async ({ page }) => {
  // Directement à l'API, avec la session du navigateur : ce que l'interface ne propose pas
  test.skip(!demoAccounts.size, 'E2E_DEMO_FILE absent');
  await page.goto('/market/login');
  await login(page, 'staff@demo.caba.test', demoAccounts.get('staff'));
  await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible();
  const read = (path: string) =>
    page.evaluate(async (url) => {
      const session = /caba_session_id=([^;.]*)/.exec(document.cookie)?.[1] ?? '';
      const reply = await fetch(`/api/v1/market/${url}`, {
        headers: { Accept: 'application/json', 'X-Session': session },
      });
      return { status: reply.status, body: (await reply.json()) as { data?: unknown[] } };
    }, path);
  // Un employé traite les commandes de sa boutique ; dans son compte d'acheteur, il n'a que ses achats
  expect(await read('account/orders')).toMatchObject({ status: 200, body: { data: [] } });
  expect(await read('account/addresses')).toMatchObject({ status: 200, body: { data: [] } });
  await page.context().clearCookies();
  expect((await read('account/orders')).status).toBe(401);
});
