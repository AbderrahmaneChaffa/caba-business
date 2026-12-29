import { test } from '@playwright/test';
import { loginAs } from '../e2e/helpers';
import { openAdministration } from '../e2e/superAdmin';
import { session, settled } from './stage';

// Connexions faites une fois, hors caméra : aucun identifiant n'apparaît ensuite
test('commerçant', async ({ page }) => {
  await loginAs(page, 'owner');
  // La demande fictive du support s'afficherait en tête du tableau de bord
  await page.goto('/settings');
  await settled(page);
  const refuse = page.getByRole('button', { name: 'Refuser', exact: true });
  if (await refuse.isVisible()) {
    await refuse.click();
    await refuse.waitFor({ state: 'hidden' });
  }
  await page.context().storageState({ path: session('owner') });
});

test('administration', async ({ page }) => {
  await openAdministration(page);
  await page.context().storageState({ path: session('superadmin') });
});
