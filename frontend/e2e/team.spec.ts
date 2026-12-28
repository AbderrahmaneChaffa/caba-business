import { expect, test } from '@playwright/test';
import {
  choose,
  PASSWORD,
  breathe,
  expectNoOverflow,
  mailedLink,
  newEmail,
  openAccount,
  ready,
  shot,
  watchErrors,
} from './helpers';

const INVITE_LINK = /https?:\/\/\S+\/invite\/\w+/;

test('une personne invitée crée son compte, voit ce que son rôle permet, puis perd l’accès', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });

  // Un rôle propre à l'entreprise, à partir d'un rôle commun
  await menu.getByRole('link', { name: 'Équipe' }).click();
  await ready(page);
  await expect(page.getByText(/Personnes : 1 sur 3/)).toBeVisible();
  await page.getByRole('tab', { name: 'Rôles' }).click();
  await page.getByRole('button', { name: 'Créer un rôle à partir de Employé' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom').fill('Magasinier');
  await dialog.getByLabel('Description').fill('Tient le dépôt');
  await dialog.getByLabel('Voir les dépenses').uncheck();
  await expect(dialog.getByLabel('Saisir des dépenses')).not.toBeChecked();
  await shot(page, '70-role-formulaire', true);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Magasinier' })).toBeVisible();
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Magasinier' })
    .getByText('Ce que ce rôle permet')
    .click();
  await shot(page, '71-roles', true);

  // Invitation par e-mail
  const email = newEmail();
  await page.getByRole('tab', { name: 'Membres' }).click();
  await page.getByRole('button', { name: 'Inviter une personne' }).click();
  await dialog.getByLabel('Adresse e-mail').fill(email);
  await choose(dialog.getByLabel('Rôle'), 'Magasinier');
  await expect(dialog.getByText('Tient le dépôt')).toBeVisible();
  await shot(page, '72-invitation-formulaire');
  await dialog.getByRole('button', { name: 'Envoyer l’invitation' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('region', { name: 'Invitations en attente' })).toContainText(email);
  await expect(page.getByText(/Personnes : 2 sur 3/)).toBeVisible();
  await shot(page, '73-equipe', true);

  // La personne ouvre le lien sur son téléphone
  const link = await mailedLink(request, email, INVITE_LINK);
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'fr-FR',
    baseURL: new URL(page.url()).origin,
  });
  const guest = await phone.newPage();
  errors.push(...watchErrors(guest));
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'Rejoindre Atelier Belkacem' })).toBeVisible();
  await expect(guest.getByText('avec le rôle : Magasinier')).toBeVisible();
  await expect(guest.getByLabel('Adresse e-mail')).toHaveValue(email);
  await expectNoOverflow(guest);
  await shot(guest, '74-invitation-telephone', true);
  await guest.getByLabel('Nom complet').fill('Karim Saadi');
  await guest.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await guest.getByLabel('Confirmez le mot de passe').fill(PASSWORD);
  // 5 essais par minute et par adresse : attendre si d'autres parcours viennent d'en faire
  for (let status = 429; status === 429;) {
    const answered = guest.waitForResponse((response) => response.url().endsWith('/auth/register'));
    await guest.getByRole('button', { name: 'Créer mon compte et rejoindre' }).click();
    const response = await answered;
    status = response.status();
    if (status === 429)
      await guest.waitForTimeout(1000 * (Number(response.headers()['retry-after']) + 1));
  }
  // Directement dans l'espace, sans confirmation d'adresse à refaire
  await expect(guest.getByRole('heading', { name: 'Bonjour Karim Saadi' })).toBeVisible();
  await expect(guest.getByRole('banner')).toContainText('Atelier Belkacem');
  await guest.getByRole('button', { name: 'Ouvrir le menu' }).click();
  const guestMenu = guest.getByRole('dialog');
  await expect(guestMenu.getByRole('link', { name: 'Achats' })).toBeVisible();
  await expect(guestMenu.getByRole('link', { name: 'Dépenses' })).toHaveCount(0);
  await expect(guestMenu.getByRole('link', { name: 'Paramètres' })).toHaveCount(0);
  await guestMenu.getByRole('link', { name: 'Équipe' }).click();
  await expect(guest.getByText('Karim Saadi (vous)')).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Inviter une personne' })).toHaveCount(0);
  await expectNoOverflow(guest);
  // Le lien a servi : il ne fonctionne plus
  const reused = await phone.newPage();
  await reused.goto(link);
  await expect(
    reused.getByRole('heading', { name: 'Cette invitation n’est plus valable' })
  ).toBeVisible();
  await reused.close();

  // Changement de rôle, pris en compte sans nouvelle connexion
  await breathe(page);
  await page.reload();
  await page.getByRole('button', { name: 'Modifier l’accès de Karim Saadi' }).click();
  await choose(dialog.getByLabel('Rôle'), 'Comptable');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await guest.reload();
  await guest.getByRole('button', { name: 'Ouvrir le menu' }).click();
  await expect(guestMenu.getByRole('link', { name: 'Dépenses' })).toBeVisible();
  await guest.keyboard.press('Escape');

  // Le journal retrace ce qui vient de se passer
  await page.getByRole('tab', { name: 'Journal' }).click();
  const log = page.getByRole('list', { name: 'Journal' });
  await expect(log.getByRole('listitem').filter({ hasText: 'Invitation' }).first()).toContainText(
    email
  );
  await expect(log.getByRole('listitem').filter({ hasText: 'Magasinier' })).toHaveCount(1);
  await shot(page, '75-journal', true);

  // Retrait : l'accès cesse aussitôt
  await page.getByRole('tab', { name: 'Membres' }).click();
  await page.getByRole('button', { name: 'Retirer Karim Saadi' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByText(/Personnes : 1 sur 3/)).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Vous n’êtes membre d’aucun espace')).toBeVisible();
  await phone.close();
  expect(errors).toEqual([]);
});

test('paramètres de l’espace, sur téléphone, tablette et en arabe', async ({ page, request }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await openAccount(page, request);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await menu.getByRole('link', { name: 'Paramètres' }).click();
  await ready(page);
  await page.getByLabel('Nom de l’espace').fill('Belkacem Import');
  await page.getByLabel('Description').fill('Pièces automobiles et outillage');
  await choose(page.getByLabel('Fuseau horaire'), 'Europe/Istanbul');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('banner')).toContainText('Belkacem Import');
  await page.reload();
  await expect(page.getByLabel('Fuseau horaire')).toHaveAttribute('data-value', 'Europe/Istanbul');
  await expect(page.getByLabel('Description')).toHaveValue('Pièces automobiles et outillage');
  await shot(page, '76-parametres', true);

  await breathe(page);
  for (const [name, width, height] of [
    ['tablette', 820, 1180],
    ['telephone', 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of ['/settings', '/team', '/team?tab=roles', '/team?tab=activity']) {
      await breathe(page, 12);
      await page.goto(path);
      await ready(page);
      await expectNoOverflow(page);
      await shot(page, `77-${name}${path.replace(/\W+/g, '-')}`, true);
    }
  }
  await breathe(page);
  await page.getByRole('button', { name: /Langue/ }).click();
  await page.getByRole('menuitemradio', { name: 'العربية' }).click();
  for (const path of ['/team', '/team?tab=roles', '/settings']) {
    await page.goto(path);
    await ready(page);
    await expectNoOverflow(page);
    await shot(page, `78-arabe${path.replace(/\W+/g, '-')}`, true);
  }
  expect(errors).toEqual([]);
});
