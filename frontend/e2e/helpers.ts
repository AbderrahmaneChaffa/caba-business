import { existsSync, readFileSync } from 'node:fs';
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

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
 * Un parcours va plus vite qu'une personne : quand il approche des 120 requêtes par minute, il attend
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
    if (message.type() !== 'error' || message.text().startsWith('Failed to load resource')) return;
    // L'antivirus Kaspersky ajoute son script aux pages http ; la politique de sécurité le bloque, à raison
    if (/^Loading the script 'https?:\/\/[a-z0-9.]+\.kaspersky-labs\.com\//.test(message.text()))
      return;
    errors.push(`console : ${message.text()}`);
  });
  page.on('response', (response) => {
    const {
      'x-ratelimit-limit': limit,
      'x-ratelimit-remaining': remaining,
      'x-ratelimit-reset': reset,
    } = response.headers();
    // Annonces et réglages publics ont leur propre compteur
    if (limit === '120' && !/\/(platform|announcements)$/.test(response.url()))
      budgets.set(page, { remaining: Number(remaining), reset: Number(reset) });
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

/** 5 essais par minute pour un compte : au-delà, attendre comme le demande l'API. */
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

/** Pièce jointe du premier message reçu par Mailpit pour cette adresse. */
export async function mailedAttachment(request: APIRequestContext, email: string) {
  let file: { name: string; type: string } | undefined;
  await expect
    .poll(
      async () => {
        const list = await request.get(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`
        );
        const { messages } = (await list.json()) as { messages: { ID: string }[] };
        if (!messages[0]) return undefined;
        const { Attachments: files } = (await (
          await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)
        ).json()) as { Attachments: { FileName: string; ContentType: string }[] };
        if (files[0]) file = { name: files[0].FileName, type: files[0].ContentType };
        return file;
      },
      { timeout: 30_000, message: 'facture attendue dans Mailpit' }
    )
    .toBeTruthy();
  return file;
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

/**
 * Ouvre une liste et y touche une possibilité, désignée par son libellé, sa valeur ou sa place. Une très longue
 * liste n'affiche que le début : comme une personne, on tape alors ce qu'on cherche.
 */
export async function choose(field: Locator, wanted: string | number) {
  const page = field.page();
  await field.click();
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options.first()).toBeVisible();
  const option =
    typeof wanted === 'number'
      ? options.nth(wanted)
      : options
          .filter({ has: page.getByText(wanted, { exact: true }) })
          .or(page.locator(`[role="option"][data-option="${wanted}"]`))
          .first();
  if (typeof wanted === 'string' && (await option.count()) === 0) await page.keyboard.type(wanted);
  await option.click();
  await expect(page.getByRole('listbox')).toBeHidden();
}

/** Compte neuf, adresse confirmée, tableau de bord ouvert. */
export async function openAccount(page: Page, request: APIRequestContext) {
  const email = newEmail();
  await register(page, email);
  await page.goto(await mailedLink(request, email, /https?:\/\/\S+\/verify-email\?\S+/));
  await expect(page.getByRole('heading', { name: 'Adresse confirmée' })).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Bonjour Amina Belkacem' })).toBeVisible();
  return email;
}

/** Fournisseur, produit en cartons de 40 et argent changé à 250 : le minimum pour acheter. */
export async function prepare(page: Page) {
  await page.goto('/suppliers/new');
  await page.getByLabel('Nom', { exact: true }).fill('Saatçi Toptan');
  await choose(page.getByLabel('Pays'), 'TR');
  await choose(page.getByLabel('Devise'), 'EUR · euro');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Saatçi Toptan' })).toBeVisible();

  await page.goto('/products/new');
  await page.getByLabel('Nom', { exact: true }).fill('Montre classique');
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await choose(page.getByLabel('Conditionnement', { exact: true }), 'Carton');
  await page.getByLabel('Contenu (Pièce)').fill('40');
  await choose(page.getByLabel('Unité d’achat habituelle'), 'Carton');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Montre classique' })).toBeVisible();

  await page.goto('/trips/new');
  await page.getByLabel('Nom', { exact: true }).fill('Istanbul');
  await choose(page.getByLabel('Pays'), 'TR');
  await choose(page.getByLabel('Devise principale'), 'EUR · euro');
  await page.getByLabel('Budget total (DA)').fill('50 000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle opération' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant remis').fill('25 000');
  await dialog.getByLabel('Montant reçu').fill('100');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('region', { name: 'Change et taux' })).toContainText('100 EUR');
}

/** 10 cartons de 40 montres à 10 EUR, soit 100 EUR et 25 000 DA. */
export async function fillOrder(page: Page) {
  await page
    .getByRole('region', { name: 'Achats' })
    .getByRole('link', { name: 'Nouvel achat' })
    .click();
  await choose(page.getByLabel('Fournisseur', { exact: true }), 'Saatçi Toptan');
  await expect(page.getByLabel('Devise')).toContainText('EUR · euro');
  await expect(page.getByText('Vide : 250 DA, votre dernier taux connu.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Produit 1' }).fill('montre');
  await page.getByRole('option', { name: /Montre classique/ }).click();
  await page.getByLabel('Quantité').fill('10');
  await page.getByLabel('Prix (EUR)').fill('10');
  await expect(page.getByText('400 pcs')).toBeVisible();
  await expect(page.getByText(/^25\s000 DA$/)).toBeVisible();
}

/** Un numéro neuf à chaque parcours : une boutique n'accepte que cinq commandes sans réponse du même. */
export const newPhone = () => `0661 ${String(Date.now()).slice(-6)}`;

/** Ajoute un article de la boutique de démonstration au panier. */
export async function addToCart(page: Page, product: RegExp, times = 1) {
  await page.goto('/market/search');
  await page.getByRole('link', { name: product }).click();
  const more = page.getByRole('button', { name: /^Un de plus/ }).first();
  for (let extra = 1; extra < times; extra++) await more.click();
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await expect(page.getByText('Ajouté au panier', { exact: true })).toBeVisible();
}

/** Remplit la commande et l'envoie. Rend son numéro. */
export async function order(page: Page, phone: string, email = '') {
  await page.goto('/market/checkout');
  await page.getByLabel('Nom et prénom').fill('Yacine Haddad');
  await page.getByLabel('Téléphone').fill(phone);
  await page.getByLabel('E-mail (facultatif)').fill(email);
  const address = page.getByLabel('Adresse', { exact: true });
  if (await address.isVisible()) {
    await choose(page.getByLabel('Wilaya', { exact: true }), '16');
    await page.getByLabel('Commune').fill('Bab El Oued');
    await address.fill('3, rue de la Casbah');
  }
  await page.getByRole('button', { name: 'Confirmer la commande' }).click();
  await expect(page.getByRole('heading', { name: 'Votre commande est envoyée' })).toBeVisible();
  const number = await page.getByText(/^CM-[0-9A-Z]{4}-[0-9A-Z]{4}$/).innerText();
  return number;
}
