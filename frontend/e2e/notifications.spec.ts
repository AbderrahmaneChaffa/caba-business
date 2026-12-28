import { expect, test } from '@playwright/test';
import {
  choose,
  breathe,
  demoAccounts,
  expectNoOverflow,
  loginAs,
  ready,
  shot,
  watchErrors,
} from './helpers';

test('dépense à approuver : le comptable est prévenu, puis l’employé apprend la décision', async ({
  browser,
}) => {
  test.skip(!demoAccounts.has('staff'), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
  test.setTimeout(240_000);
  const vendor = `Parking ${Date.now()}`;
  const open = async (role: string) => {
    const page = await (await browser.newContext()).newPage();
    const errors = watchErrors(page);
    await loginAs(page, role);
    return { page, errors };
  };
  const staff = await open('staff');
  await staff.page.goto('/expenses/new');
  await choose(staff.page.getByLabel('Catégorie'), 1);
  await staff.page.getByLabel('Montant', { exact: true }).fill('1234,5');
  await staff.page.getByLabel('Payé à').fill(vendor);
  await staff.page.getByRole('button', { name: 'Envoyer pour approbation' }).click();
  await expect(staff.page.getByRole('heading', { name: vendor })).toBeVisible();

  const accountant = await open('accountant');
  await accountant.page.getByRole('link', { name: /^Notifications : \d+ notification/ }).click();
  await ready(accountant.page);
  const notice = accountant.page.getByRole('link', { name: /1\s234,50 DA/ }).first();
  await expect(notice).toContainText('a saisi une dépense à approuver');
  await shot(accountant.page, '94-notifications', true);
  await notice.click();
  await expect(accountant.page.getByRole('heading', { name: vendor })).toBeVisible();
  await accountant.page.getByRole('button', { name: 'Refuser' }).click();
  const dialog = accountant.page.getByRole('dialog');
  await dialog.getByLabel('Motif').fill('Reçu manquant');
  await dialog.getByRole('button', { name: 'Refuser' }).click();
  await expect(accountant.page.getByText(/Reçu manquant/)).toBeVisible();

  await staff.page.goto('/notifications');
  await expect(
    staff.page.getByRole('link', { name: /a refusé votre dépense .*Reçu manquant/ }).first()
  ).toBeVisible();
  // Un employé prépare les commandes en ligne, mais n'est pas prévenu de ce que les clients doivent
  await staff.page.getByRole('tab', { name: 'Mes choix' }).click();
  await expect(staff.page.getByRole('row')).toHaveCount(7);
  await expect(staff.page.getByRole('row', { name: /retard de paiement/ })).toHaveCount(0);
  await staff.page.getByRole('tab', { name: 'Reçues' }).click();
  await staff.page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
  await expect(staff.page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();

  expect([...staff.errors, ...accountant.errors]).toEqual([]);
});

test('alertes du matin du propriétaire, ses choix et la relance d’un client, sur téléphone aussi', async ({
  page,
}) => {
  test.skip(!demoAccounts.has('owner'), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await loginAs(page, 'owner');
  await page.goto('/notifications');
  await ready(page);
  // Une journée d'activité peut repousser l'alerte du matin sur une autre page
  const late = page.getByRole('link', { name: /dont l’échéance est passée/ }).first();
  const next = page.getByRole('button', { name: 'Suivant', exact: true });
  const findLate = async () => {
    for (let number = 2; !(await late.isVisible()); number++) {
      await next.click();
      await expect(page.getByText(`Page ${number} sur`)).toBeVisible();
      await ready(page);
    }
  };
  await findLate();
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoOverflow(page);
  await shot(page, '95-notifications-telephone', true);
  await page.getByRole('tab', { name: 'Mes choix' }).click();
  await ready(page);
  // Le propriétaire reçoit tout : une ligne par évènement, et l'en-tête
  await expect(page.getByRole('row')).toHaveCount(14);
  await expectNoOverflow(page);
  await shot(page, '96-choix-telephone', true);
  await breathe(page);

  await page.getByRole('tab', { name: 'Reçues' }).click();
  await ready(page);
  await findLate();
  await late.click();
  await ready(page);
  await expect(page.getByRole('tab', { name: 'Créances' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await page
    .getByRole('button', { name: /^Relancer / })
    .first()
    .click();
  const link = page.getByRole('menuitem', { name: 'Par WhatsApp' });
  await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/213\d+\?text=Bonjour/);
  await shot(page, '97-relance-telephone');
  await expectNoOverflow(page);

  // En arabe et sombre, sur téléphone puis sur tablette
  await page.evaluate(() => {
    localStorage.setItem('locale', 'ar');
    localStorage.setItem('theme', 'dark');
  });
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'الإشعارات', level: 1 })).toBeVisible();
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '98-notifications-arabe-sombre', true);
  await page.goto('/offline');
  await ready(page);
  await expectNoOverflow(page);
  await shot(page, '99-hors-connexion-arabe-sombre', true);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expectNoOverflow(page);
  await shot(page, '99b-hors-connexion-tablette');
  expect(errors).toEqual([]);
});
