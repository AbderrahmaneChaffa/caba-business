import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:8025';
const SHOTS = process.env.E2E_SCREENSHOTS;
const PASSWORD = 'Parcours-2026!';

const newEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`;
const shot = async (page: Page, name: string, fullPage = false) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};

/** Toute erreur JavaScript ou réponse 5xx fait échouer le parcours. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`JS : ${error.message}`));
  page.on('console', (message) => {
    // Les refus attendus (401, 403, 422) sont journalisés par le navigateur lui-même
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(`console : ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Nom complet').fill('Amina Belkacem');
  await page.getByLabel('Nom de l’entreprise').fill('Atelier Belkacem');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmez le mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('heading', { name: 'Confirmez votre adresse e-mail' })).toBeVisible();
}

/** Lien contenu dans le dernier message reçu par Mailpit pour cette adresse. */
async function mailedLink(request: APIRequestContext, email: string, pattern: RegExp) {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const list = await request.get(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`
        );
        const { messages } = (await list.json()) as { messages: { ID: string }[] };
        for (const { ID } of messages) {
          const { Text } = (await (
            await request.get(`${MAILPIT}/api/v1/message/${ID}`)
          ).json()) as { Text: string };
          link ??= Text.match(pattern)?.[0];
        }
        return link;
      },
      { timeout: 20_000, message: 'e-mail attendu dans Mailpit' }
    )
    .toBeTruthy();
  const url = new URL(link as string);
  return url.pathname + url.search;
}

async function login(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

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
  await page.goto('/sales');
  await expect(page.getByText(/Ce module n’est pas encore développé/)).toBeVisible();
  await shot(page, '11-module-a-venir');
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

  const token = await page.evaluate(() => sessionStorage.getItem('caba-auth'));
  const bearer = (JSON.parse(token ?? '{}') as { state: { token: string } }).state.token;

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

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow, `débordement horizontal sur ${page.url()}`).toBeLessThanOrEqual(0);
}
