import { expect, test } from '@playwright/test';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  login,
  loginAs,
  ready,
  shot,
  watchErrors,
} from './helpers';
import { phone } from './totp';

const DEMO = 'Caba Démo (données fictives)';
const PAGES = {
  Comptes: '61-admin-comptes',
  Espaces: '62-admin-espaces',
  Abonnements: '63-admin-abonnements',
  Offres: '64-admin-offres',
  Annonces: '65-admin-annonces',
  Journal: '66-admin-journal',
  'État du système': '67-admin-systeme',
  Réglages: '68-admin-reglages',
};

/**
 * Le compte SuperAdmin Demo active la double authentification au début et la retire à la fin : le
 * parcours peut être rejoué. S'il s'arrête en route : « php artisan demo:setup --reset-passwords ».
 */
test('SuperAdmin : double authentification, gestion de la plateforme et données fermées sans accord', async ({
  page,
  browser,
}) => {
  test.skip(!demoAccounts.has('superadmin'), 'Lancer « php artisan demo:setup »');
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  const password = demoAccounts.get('superadmin') as string;

  // Rien ne s'ouvre avant la double authentification
  await page.goto('/login');
  await login(page, 'superadmin@demo.caba.test', password);
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
  await page.getByLabel('Mot de passe actuel').fill(password);
  await page.getByRole('button', { name: 'Activer la double authentification' }).click();
  await expect(page.getByRole('img', { name: 'QR code à scanner' })).toBeVisible();
  const secret = (await page.locator('code').innerText()).replace(/\s/g, '');
  const recovery = await page
    .getByRole('region', { name: 'Codes de secours' })
    .getByRole('listitem')
    .first()
    .innerText();
  const nextCode = phone(page, secret);
  await page.getByLabel('Code à 6 chiffres').fill('000000');
  await page.getByRole('button', { name: 'Confirmer et activer' }).click();
  await expect(page.getByText(/Ce code n’est pas valable/)).toBeVisible();
  await page.getByLabel('Code à 6 chiffres').fill(await nextCode());
  await page.getByRole('button', { name: 'Confirmer et activer' }).click();
  await expect(page.getByText('Double authentification activée')).toBeVisible();

  // Vue d'ensemble et chaque page, sur ordinateur, tablette et téléphone
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible();
  await ready(page);
  await shot(page, '60-admin', true);
  const menu = page.getByRole('navigation', { name: 'Navigation de l’administration' });
  for (const [name, picture] of Object.entries(PAGES)) {
    await breathe(page, 15);
    await menu.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await ready(page);
    await shot(page, picture, true);
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expectNoOverflow(page);
    }
    await shot(page, `${picture}-telephone`, true);
    await page.setViewportSize({ width: 1280, height: 720 });
  }

  // Arabe, thème sombre, téléphone
  await breathe(page);
  await page.evaluate(() => localStorage.setItem('theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/logs');
  await ready(page);
  await shot(page, '66b-admin-journal-sombre');
  await page.getByRole('button', { name: /^Langue/ }).click();
  await page.getByRole('menuitemradio', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/admin');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '60b-admin-arabe', true);
  await page.getByRole('button', { name: /^اللغة/ }).click();
  await page.getByRole('menuitemradio', { name: 'Français' }).click();
  await page.evaluate(() => localStorage.setItem('theme', 'light'));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  await ready(page);

  // Suspendre puis réactiver un compte fictif
  await breathe(page);
  await menu.getByRole('link', { name: 'Comptes' }).click();
  await page.getByLabel('Nom, e-mail ou téléphone').fill('mitidja');
  await page.getByRole('link', { name: 'Rania Mitidja' }).click();
  await page.getByRole('button', { name: 'Suspendre' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif').fill('Vérification de parcours');
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(page.getByRole('button', { name: 'Réactiver' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Derniers événements' })).toContainText(
    'Compte suspendu'
  );
  await shot(page, '69-admin-compte', true);
  await page.getByRole('button', { name: 'Réactiver' }).click();
  await dialog.getByLabel('Motif').fill('Vérification terminée');
  await dialog.getByRole('button', { name: 'Réactiver' }).click();
  await expect(page.getByRole('button', { name: 'Suspendre' })).toBeVisible();

  // Les données d'un commerçant restent fermées tant qu'il n'a pas donné son accord
  await menu.getByRole('link', { name: 'Espaces' }).click();
  await page.getByLabel('Espace, nom ou e-mail du propriétaire').fill('Caba Démo');
  await page.getByRole('link', { name: DEMO }).click();
  const support = page.getByRole('region', { name: 'Accès du support' });
  await expect(support).toBeVisible();
  const running = support.getByRole('button', { name: /Retirer la demande|Terminer l’accès/ });
  if (await running.count()) await running.click();
  await support.getByRole('button', { name: 'Demander l’accès' }).click();
  await dialog.getByLabel('Motif').fill('Vérifier la répartition du transport');
  await dialog.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(running).toBeVisible();
  await shot(page, '70-admin-espace', true);
  const workspacePage = page.url();
  await page.goto(`${workspacePage}/support`);
  await expect(page.getByText(/n’a pas ouvert l’accès/)).toBeVisible();

  // Le propriétaire accepte depuis son téléphone
  const merchant = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'fr-FR',
    baseURL: new URL(page.url()).origin,
  });
  const owner = await merchant.newPage();
  errors.push(...watchErrors(owner));
  await loginAs(owner, 'owner');
  await owner.getByRole('link', { name: 'Répondre' }).click();
  await expect(owner.getByText('Vérifier la répartition du transport').first()).toBeVisible();
  await expectNoOverflow(owner);
  await owner.getByRole('region', { name: 'Accès du support' }).scrollIntoViewIfNeeded();
  await shot(owner, '71-support-proprietaire');
  await owner.getByRole('button', { name: 'Autoriser 24 heures' }).click();
  await expect(owner.getByRole('button', { name: 'Arrêter l’accès' })).toBeVisible();

  await breathe(page);
  await page.goto(`${workspacePage}/support`);
  await expect(page.getByText(/Cette lecture est enregistrée/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Achats' })).toContainText('DEMO-A1');
  await shot(page, '72-support-lecture', true);

  // Il l'arrête : la lecture se ferme aussitôt
  await owner.getByRole('button', { name: 'Arrêter l’accès' }).click();
  await expect(owner.getByText('Aucune demande pour l’instant.')).toBeVisible();
  await page.reload();
  await expect(page.getByText(/n’a pas ouvert l’accès/)).toBeVisible();

  // Un propriétaire n'entre pas dans l'administration
  await owner.goto('/admin/users');
  await expect(owner.getByText('Votre rôle ne donne pas accès à cette page.')).toBeVisible();
  await merchant.close();

  // Tout est dans le journal
  await breathe(page);
  await page.goto('/admin/logs?category=admin');
  for (const event of [
    'Compte suspendu',
    'Accès aux données demandé',
    'Données du commerçant lues',
  ])
    await expect(page.getByText(event).first()).toBeVisible();

  // Reconnexion : le mot de passe ne suffit plus, un code de secours remplace le téléphone
  await page.getByRole('button', { name: /SuperAdmin Demo/ }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, 'superadmin@demo.caba.test', password);
  await expect(page.getByRole('heading', { name: 'Code de vérification' })).toBeVisible();
  await shot(page, '73-code');
  await page.getByRole('button', { name: 'Je n’ai pas mon téléphone' }).click();
  await page.getByLabel('Code de secours').fill(recovery);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible();

  // Retirée, la double authentification referme l'administration
  await menu.getByRole('link', { name: 'Mon profil' }).click();
  await page.getByRole('button', { name: 'Désactiver la double authentification' }).click();
  await dialog.getByLabel('Code de vérification').fill(await nextCode());
  await dialog.getByRole('button', { name: 'Désactiver la double authentification' }).click();
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
  expect(errors).toEqual([]);
});
