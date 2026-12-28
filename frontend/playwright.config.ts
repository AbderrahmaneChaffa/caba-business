import { defineConfig } from '@playwright/test';

/**
 * Parcours complet dans un vrai navigateur, contre une pile Docker en fonctionnement.
 *
 * Ces tests créent des comptes : l'adresse de la pile est donc obligatoire, pour ne jamais viser
 * la base de développement par défaut.
 */
const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) throw new Error('E2E_BASE_URL est obligatoire (adresse d’une pile jetable).');

const ADMINISTRATION = /admin(-market)?\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  expect: { timeout: 10_000 },
  reporter: 'list',
  outputDir: './node_modules/.tmp/playwright',
  projects: [
    // À lancer seule, après l'autre : ces parcours partagent l'unique compte SuperAdmin de démonstration
    // et suspendent un instant la boutique dont les autres se servent. « npm run test:e2e » le fait.
    { name: 'administration', testMatch: ADMINISTRATION, workers: 1 },
    { name: 'parcours', testIgnore: ADMINISTRATION },
  ],
  use: {
    baseURL,
    // « msedge » ou « chrome » : navigateur déjà installé. Vide : Chromium de Playwright.
    ...(process.env.E2E_CHANNEL && { channel: process.env.E2E_CHANNEL }),
    locale: 'fr-FR',
    timezoneId: 'Africa/Algiers',
    // Un élément introuvable échoue vite, sans attendre la fin du parcours
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
  },
});
