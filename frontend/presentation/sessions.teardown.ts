import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { test } from '@playwright/test';
import { closeAdministration } from '../e2e/superAdmin';
import { CONTAINER } from './playwright.config';
import { session } from './stage';

/** SuperAdmin Demo retrouve l'état de son installation : la double authentification sera proposée à sa connexion. */
test('rend le compte SuperAdmin et oublie les sessions', async ({ browser }) => {
  test.skip(!existsSync(session('superadmin')));
  const context = await browser.newContext({ storageState: session('superadmin') });
  const code = () => {
    const command = ['exec', CONTAINER, 'php', 'artisan', 'demo:code'];
    return Promise.resolve(execFileSync('docker', command, { encoding: 'utf8' }).trim());
  };
  await closeAdministration(await context.newPage(), code);
  await context.close();
  for (const name of ['owner', 'superadmin']) rmSync(session(name), { force: true });
});
