import { expect, test } from '@playwright/test';
import {
  PASSWORD,
  expectNoOverflow,
  login,
  mailedLink,
  newEmail,
  register,
  shot,
  watchErrors,
} from './helpers';

test('inscription, confirmation par e-mail, tableau de bord, déconnexion, reconnexion', async ({
  page,
  request,
}) => {
  const errors = watchErrors(page);
  const email = newEmail();

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Starter/ })).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'Inscription' }).click();
  await expect(page).toHaveURL(/\/register$/);

  await register(page, email);
  await shot(page, '04-confirmation');
  const link = await mailedLink(request, email, /https?:\/\/\S+\/verify-email\?\S+/);

  // Le lien s'ouvre dans un autre onglet, sans session ; l'onglet d'origine doit suivre seul
  const mailTab = await page.context().newPage();
  await mailTab.goto(link);
  await expect(mailTab.getByRole('heading', { name: 'Adresse confirmée' })).toBeVisible();
  await mailTab.close();
  await page.bringToFront();
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Aucune vente enregistrée')).toBeVisible();
  await expect(page.getByText('Espace « Atelier Belkacem » créé')).toBeVisible();
  await shot(page, '05-tableau-de-bord', true);

  // La session survit au rechargement
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();

  // Même session sur un écran de téléphone, puis en arabe et en thème sombre
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoOverflow(page);
  await shot(page, '08-tableau-de-bord-mobile', true);
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  await page.waitForTimeout(200);
  await shot(page, '09-tiroir-mobile');
  await page.getByRole('dialog').getByRole('link', { name: 'Mon profil' }).click();
  await expect(page.getByRole('heading', { name: 'Mon profil' })).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, '10-profil-mobile', true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/subscriptions');
  await expect(page.getByText(/^Essai gratuit jusqu’au/)).toBeVisible();
  await shot(page, '11-abonnement');
  await page.goto('/dashboard');
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('مرحبا');
  await expectNoOverflow(page);
  await shot(page, '12-tableau-de-bord-arabe-sombre', true);
  await page.evaluate(() => {
    localStorage.setItem('locale', 'fr');
    localStorage.setItem('theme', 'light');
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();

  // Le jeton vit dans un cookie que le code de la page ne peut pas lire
  const session = (await page.context().cookies()).find((cookie) => cookie.name === 'caba_session');
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api' });
  const bearer = decodeURIComponent(session?.value ?? '');
  const readable = await page.evaluate(() => JSON.stringify([document.cookie, { ...sessionStorage }, { ...localStorage }]));
  expect(readable).toContain('caba_session_id');
  expect(readable).not.toContain(bearer.split('|').pop());

  await page.getByRole('button', { name: /Menu du compte/ }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  await expect(page.getByText('Vous êtes déconnecté.')).toBeVisible();

  // L'ancien jeton est refusé par l'API, pas seulement oublié par le navigateur
  const replay = await request.get('/api/v1/user', {
    headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
  });
  expect(replay.status()).toBe(401);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);

  await login(page, email, 'mauvais-mot-de-passe');
  await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.');
  await login(page, email);
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();

  expect(errors).toEqual([]);
});

test('adresse déjà utilisée, puis mot de passe oublié', async ({ page, request }) => {
  const errors = watchErrors(page);
  const email = newEmail();
  await register(page, email);
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto('/register');
  await page.getByLabel('Nom complet').fill('Autre Personne');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmez le mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByLabel('Adresse e-mail')).toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/register$/);

  await page.goto('/forgot-password');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await expect(
    page.getByRole('heading', { name: 'Vérifiez votre boîte de réception' })
  ).toBeVisible();

  await page.goto(await mailedLink(request, email, /https?:\/\/\S+\/reset-password\/\S+/));
  await page.getByLabel('Nouveau mot de passe').fill(`${PASSWORD}2`);
  await page.getByLabel('Confirmez le mot de passe').fill(`${PASSWORD}2`);
  await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, email, `${PASSWORD}2`);
  // Compte jamais confirmé : il reste sur la confirmation, sans accès au tableau de bord
  await expect(page.getByRole('heading', { name: 'Confirmez votre adresse e-mail' })).toBeVisible();
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/verify-email$/);

  expect(errors).toEqual([]);
});

for (const [name, width, height] of [
  ['bureau', 1440, 900],
  ['tablette', 820, 1180],
  ['mobile', 390, 844],
] as const) {
  test(`affichage ${name} sans débordement`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width, height });

    for (const [path, file] of [
      ['/', '01-accueil'],
      ['/register', '02-inscription'],
      ['/login', '03-connexion'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if (path === '/') await expect(page.getByRole('heading', { name: /Starter/ })).toBeVisible();
      await expectNoOverflow(page);
      await shot(page, `${file}-${name}`, true);
    }

    if (name === 'mobile') {
      await page.goto('/');
      await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
      await shot(page, '06-menu-mobile');
      await page.locator('#public-menu').getByRole('link', { name: 'Tarifs' }).click();
      await expect(page.locator('#tarifs')).toBeInViewport();
    }

    await page.goto('/');
    await page.getByRole('button', { name: /Langue/ }).click();
    await page.getByRole('menuitemradio', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expectNoOverflow(page);
    await shot(page, `07-accueil-arabe-${name}`, true);

    expect(errors).toEqual([]);
  });
}
