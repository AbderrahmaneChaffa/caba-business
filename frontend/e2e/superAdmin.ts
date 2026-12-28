import { expect, type Page } from '@playwright/test';
import { demoAccounts, login } from './helpers';
import { phone } from './totp';

export const superAdminPassword = () => demoAccounts.get('superadmin') as string;

/**
 * Connecte SuperAdmin Demo et active sa double authentification. Un parcours la retire toujours à la
 * fin : il peut être rejoué. S'il s'arrête en route : « php artisan demo:setup --reset-passwords ».
 */
export async function openAdministration(page: Page) {
  await page.goto('/login');
  await login(page, 'superadmin@demo.caba.test', superAdminPassword());
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
  // Rien ne s'ouvre avant la double authentification
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
  await page.getByLabel('Mot de passe actuel').fill(superAdminPassword());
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
  return { recovery, nextCode };
}

/** Retirée, la double authentification referme l'administration. */
export async function closeAdministration(page: Page, nextCode: () => Promise<string>) {
  await page.goto('/admin/profile');
  await page.getByRole('button', { name: 'Désactiver la double authentification' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Code de vérification').fill(await nextCode());
  await dialog.getByRole('button', { name: 'Désactiver la double authentification' }).click();
  await expect(page.getByRole('heading', { name: 'Protégez d’abord ce compte' })).toBeVisible();
}
