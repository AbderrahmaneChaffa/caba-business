import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * Captures et vidéos de docs/presentation, prises sur le site de démonstration local. À lancer par
 * « scripts/presentation.sh », jamais contre un autre site : les vidéos y créent un voyage, une vente, une commande.
 */
export const WORK = resolve(import.meta.dirname, '../node_modules/.tmp/presentation');
const SITE = 'http://localhost:8080';
/** Conteneur PHP de la démonstration : jamais celui d’un autre site. */
export const CONTAINER = 'caba-demo-php-fpm-1';

// Mots de passe fictifs, tirés au sort par l'installation : lus dans la démonstration, gardés hors du dépôt
mkdirSync(WORK, { recursive: true });
process.env.E2E_DEMO_FILE = resolve(WORK, 'comptes.txt');
if (!process.env.TEST_WORKER_INDEX)
  writeFileSync(
    process.env.E2E_DEMO_FILE,
    execFileSync('docker', ['exec', CONTAINER, 'cat', 'storage/app/demo/comptes-demo.txt'])
  );

export default defineConfig({
  testDir: '.',
  outputDir: resolve(WORK, 'traces'),
  reporter: 'list',
  timeout: 600_000,
  expect: { timeout: 15_000 },
  workers: 1,
  projects: [
    { name: 'connexions', testMatch: 'sessions.setup.ts', teardown: 'fermeture' },
    { name: 'fermeture', testMatch: 'sessions.teardown.ts' },
    { name: 'captures', testMatch: 'captures.spec.ts', dependencies: ['connexions'] },
    { name: 'videos', testMatch: 'videos.spec.ts', dependencies: ['connexions'] },
  ],
  use: {
    baseURL: SITE,
    channel: process.env.E2E_CHANNEL ?? 'msedge',
    locale: 'fr-FR',
    timezoneId: 'Africa/Algiers',
    actionTimeout: 15_000,
  },
});
