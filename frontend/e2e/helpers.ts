import { existsSync, readFileSync } from 'node:fs';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:8025';
const SHOTS = process.env.E2E_SCREENSHOTS;
export const PASSWORD = 'Parcours-2026!';

export const newEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`;
export const shot = async (page: Page, name: string, fullPage = false) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};

/**
 * Mots de passe des comptes créés par « php artisan demo:setup », par rôle. E2E_DEMO_FILE désigne le
 * fichier local qui les contient ; sans lui, les parcours qui en ont besoin sont ignorés.
 */
const DEMO_FILE = process.env.E2E_DEMO_FILE ?? '';
export const demoAccounts = new Map(
  existsSync(DEMO_FILE)
    ? [...readFileSync(DEMO_FILE, 'utf8').matchAll(/(\S+)@demo\.caba\.test\s+\| (.+)/g)].map(
        ([, role, password]) => [role as string, (password as string).trim()]
      )
    : []
);

/** Requêtes encore permises dans la minute, d'après la dernière réponse de l'API. */
const budgets = new WeakMap<Page, { remaining: number; reset: number }>();

/**
 * Un parcours va plus vite qu'une personne : quand il approche des 60 requêtes par minute, il attend
 * la minute suivante. La limite elle-même n'est jamais contournée.
 */
export async function breathe(page: Page, needed = 30) {
  const budget = budgets.get(page);
  if (budget && budget.remaining < needed)
    await page.waitForTimeout(Math.max(0, budget.reset * 1000 - Date.now()) + 1500);
}

/** Toute erreur JavaScript ou réponse 5xx fait échouer le parcours. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`JS : ${error.message}`));
  page.on('console', (message) => {
    // Les refus attendus (401, 403, 422) sont journalisés par le navigateur lui-même
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(`console : ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    const {
      'x-ratelimit-limit': limit,
      'x-ratelimit-remaining': remaining,
      'x-ratelimit-reset': reset,
    } = response.headers();
    // Annonces et réglages publics ont leur propre compteur
    if (limit === '60' && !/\/(platform|announcements)$/.test(response.url()))
      budgets.set(page, { remaining: Number(remaining), reset: Number(reset) });
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

/** 5 essais par minute et par adresse IP : au-delà, attendre comme le demande l'API. */
async function submitWithinLimit(page: Page, button: string, url: string) {
  for (let status = 429; status === 429;) {
    const answered = page.waitForResponse((response) => response.url().endsWith(url));
    await page.getByRole('button', { name: button }).click();
    const response = await answered;
    status = response.status();
    if (status === 429)
      await page.waitForTimeout(1000 * (Number(response.headers()['retry-after']) + 1));
  }
}

export async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Nom complet').fill('Amina Belkacem');
  await page.getByLabel('Nom de l’entreprise').fill('Atelier Belkacem');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmez le mot de passe').fill(PASSWORD);
  await submitWithinLimit(page, 'Créer mon compte', '/auth/register');
  await expect(page.getByRole('heading', { name: 'Confirmez votre adresse e-mail' })).toBeVisible();
}

/** Lien contenu dans le dernier message reçu par Mailpit pour cette adresse. */
export async function mailedLink(request: APIRequestContext, email: string, pattern: RegExp) {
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

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await submitWithinLimit(page, 'Se connecter', '/auth/login');
}

export async function loginAs(page: Page, role: string) {
  await page.goto('/login');
  await login(page, `${role}@demo.caba.test`, demoAccounts.get(role));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');
}

/** Une page est prête quand son titre est là et qu'aucun bloc n'est encore en chargement. */
export async function ready(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.skeleton')).toHaveCount(0);
}

export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow, `débordement horizontal sur ${page.url()}`).toBeLessThanOrEqual(0);
}

/** Compte neuf, adresse confirmée, tableau de bord ouvert. */
export async function openAccount(page: Page, request: APIRequestContext) {
  const email = newEmail();
  await register(page, email);
  await page.goto(await mailedLink(request, email, /https?:\/\/\S+\/verify-email\?\S+/));
  await expect(page.getByRole('heading', { name: 'Adresse confirmée' })).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();
}
