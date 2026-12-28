import { expect, test, type Page } from '@playwright/test';
import {
  breathe,
  demoAccounts,
  expectNoOverflow,
  login,
  loginAs,
  mailedLink,
  openAccount,
  ready,
  shot,
  watchErrors,
} from './helpers';
import { closeAdministration, openAdministration, superAdminPassword } from './superAdmin';

const DEMO = 'Caba Démo (données fictives)';
const PAGES = {
  Comptes: '61-admin-comptes',
  Espaces: '62-admin-espaces',
  Abonnements: '63-admin-abonnements',
  Paiements: '69b-admin-paiements',
  Offres: '64-admin-offres',
  Annonces: '65-admin-annonces',
  Journal: '66-admin-journal',
  'État du système': '67-admin-systeme',
  Réglages: '68-admin-reglages',
};

// Les deux parcours utilisent le même compte SuperAdmin Demo : l'un après l'autre
test.describe.configure({ mode: 'default' });

test('SuperAdmin : double authentification, gestion de la plateforme et données fermées sans accord', async ({
  page,
  browser,
}) => {
  test.skip(!demoAccounts.has('superadmin'), 'Lancer « php artisan demo:setup »');
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  const { recovery, nextCode } = await openAdministration(page);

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
  await login(page, 'superadmin@demo.caba.test', superAdminPassword());
  await expect(page.getByRole('heading', { name: 'Code de vérification' })).toBeVisible();
  await shot(page, '73-code');
  await page.getByRole('button', { name: 'Je n’ai pas mon téléphone' }).click();
  await page.getByLabel('Code de secours').fill(recovery);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible();

  await closeAdministration(page, nextCode);
  expect(errors).toEqual([]);
});

/** Un justificatif : une vraie image, dessinée par le navigateur. */
async function transferPicture(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 600, 400);
    context.fillStyle = '#111';
    context.font = '28px sans-serif';
    context.fillText('Virement de test, 19 900 DA', 60, 120);
    return canvas.toDataURL('image/png').split(',')[1] as string;
  });
  return { name: 'virement.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

test('abonnement : essai, virement vérifié par l’administration, lecture seule, offre gratuite', async ({
  page: admin,
  browser,
  request,
}) => {
  test.skip(!demoAccounts.has('superadmin'), 'Lancer « php artisan demo:setup »');
  test.setTimeout(420_000);
  const errors = watchErrors(admin);
  const { nextCode } = await openAdministration(admin);

  // Le compte à créditer se saisit une fois, dans les réglages
  await admin.goto('/admin/settings');
  await admin.getByLabel('Titulaire').fill('Caba Business (compte fictif)');
  await admin.getByLabel('Banque').fill('Banque de démonstration');
  await admin.getByLabel('Numéro de compte').fill('007 99999 0000000000 00');
  await admin.getByLabel('Consigne').fill('Compte fictif : ne rien virer.');
  await admin.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(admin.getByText('Enregistré.')).toBeVisible();
  await shot(admin, '160-admin-compte-a-crediter', true);

  // Un commerçant à l'essai choisit Pro à l'année
  const merchant = await browser.newContext({
    locale: 'fr-FR',
    baseURL: new URL(admin.url()).origin,
    acceptDownloads: true,
  });
  const page = await merchant.newPage();
  errors.push(...watchErrors(page));
  const email = await openAccount(page, request);
  await page.getByRole('link', { name: 'Voir les offres' }).click();
  await expect(page.getByRole('heading', { name: 'Offre Starter' })).toBeVisible();
  await expect(page.getByText(/^Essai gratuit jusqu’au/)).toBeVisible();
  await ready(page);
  await shot(page, '161-abonnement-essai', true);
  for (const [width, height] of [
    [820, 1180],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectNoOverflow(page);
  }
  await shot(page, '161b-abonnement-essai-telephone', true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Annuel, deux mois offerts' }).click();
  await page.getByRole('button', { name: 'Choisir Pro' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('À payer').locator('..')).toContainText(/19\s900 DA/);
  await shot(page, '162-abonnement-choix');
  await dialog.getByRole('button', { name: 'Préparer le paiement' }).click();

  const payment = page.getByRole('region', { name: 'Paiement de l’offre Pro' });
  await expect(payment.getByText('007 99999 0000000000 00')).toBeVisible();
  const number = await payment.getByText(/^CB-/).innerText();
  await shot(page, '163-abonnement-virement', true);
  await payment.getByLabel('Justificatif du virement').setInputFiles(await transferPicture(page));
  await payment.getByLabel(/^Référence du virement/).fill('VIR-2026-77');
  await payment.getByRole('button', { name: 'Envoyer le justificatif' }).click();
  await expect(payment.getByText(/^Justificatif reçu/)).toBeVisible();
  // Rien n'a encore changé
  await expect(page.getByRole('heading', { name: 'Offre Starter' })).toBeVisible();

  // L'administration ouvre le justificatif, puis accepte
  await breathe(admin);
  await admin.goto('/admin');
  await admin.getByRole('link', { name: /paiements? à vérifier/ }).click();
  await admin.getByLabel('Numéro, référence ou espace').fill(number);
  await admin.getByRole('button', { name: `Vérifier ${number}` }).click();
  const review = admin.getByRole('dialog', { name: `Paiement ${number}` });
  await expect(review.getByText('Starter vers Pro · Annuel')).toBeVisible();
  await expect(review.getByLabel('Montant reçu (DA)')).toHaveValue('19900');
  await shot(admin, '164-admin-verification');
  const opened = admin.waitForResponse((response) => response.url().endsWith('/proof'));
  await review.getByRole('button', { name: 'Ouvrir virement.png' }).click();
  expect((await opened).headers()['content-type']).toBe('image/png');
  await admin.bringToFront();
  await review.getByRole('button', { name: 'Accepter' }).click();
  await expect(admin.getByText('Paiement accepté. L’abonnement est à jour.')).toBeVisible();
  await admin.goto('/admin/payments');
  await expect(admin.getByRole('region', { name: /^Encaissements/ })).toBeVisible();
  await ready(admin);
  await shot(admin, '165-admin-paiements', true);
  await admin.setViewportSize({ width: 390, height: 844 });
  await expectNoOverflow(admin);
  await shot(admin, '165b-admin-paiements-telephone', true);
  await admin.setViewportSize({ width: 1280, height: 800 });

  // L'offre est ouverte, et un e-mail l'annonce
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Offre Pro' })).toBeVisible();
  await expect(page.getByText(/^Payée jusqu’au/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Paiements' })).toContainText('Accepté');
  expect(await mailedLink(request, email, /https?:\/\/\S+\/subscriptions/)).toBe('/subscriptions');
  await shot(page, '166-abonnement-paye', true);

  // Plus payé : tout se lit et s'exporte, rien ne s'enregistre
  await breathe(admin);
  await admin
    .getByRole('row', { name: new RegExp(number) })
    .getByRole('link')
    .click();
  await admin
    .getByRole('button', { name: /^Modifier/ })
    .first()
    .click();
  const editing = admin.getByRole('dialog');
  await editing.getByLabel('Statut').selectOption({ label: 'Paiement en retard' });
  await editing.getByLabel('Motif').fill('Parcours de vérification');
  await editing.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(admin.getByText('Abonnement enregistré.')).toBeVisible();

  await breathe(page);
  await page.goto('/suppliers');
  await expect(page.getByText(/^L’abonnement n’est plus payé/)).toBeVisible();
  await ready(page);
  await expect(page.getByRole('link', { name: 'Nouveau fournisseur' })).toHaveCount(0);
  await shot(page, '167-lecture-seule');
  await page.goto('/reports');
  const download = page.waitForEvent('download', { timeout: 40_000 });
  await page.getByRole('button', { name: 'Tout exporter' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);

  // En arabe et sombre sur téléphone, puis retour à l'offre gratuite
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/subscriptions');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '168-abonnement-arabe', true);
  await page.evaluate(() => {
    localStorage.setItem('locale', 'fr');
    localStorage.setItem('theme', 'light');
  });
  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: /^Continuer gratuitement/ }).click();
  await shot(page, '169-abonnement-gratuit');
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByRole('heading', { name: 'Offre Free' })).toBeVisible();
  await page.goto('/suppliers');
  await expect(page.getByRole('link', { name: 'Nouveau fournisseur' }).first()).toBeVisible();
  await merchant.close();

  await closeAdministration(admin, nextCode);
  expect(errors).toEqual([]);
});
