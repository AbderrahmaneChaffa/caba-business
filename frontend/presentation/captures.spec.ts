import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, type Page } from '@playwright/test';
import { breathe, choose, watchErrors } from '../e2e/helpers';
import { hideAccounts, OUTPUT, session, settled } from './stage';

/** Chaque écran, dans trois formats : grand écran, ordinateur portable, téléphone. */
const FORMATS = [
  [1920, 1080],
  [1440, 900],
  [390, 844],
] as const;

type Step = (page: Page) => Promise<unknown>;
/** Nom du fichier, adresse, puis ce qu'il faut faire avant la photo. */
type Screen = [name: string, path: string, prepare?: Step];

const firstLink = (path: string) => async (page: Page) => {
  await page.locator(`main a[href^="${path}/"]:not([href$="/new"])`).first().click();
  await page.waitForURL(new RegExp(`${path}/[0-9a-f-]{36}`));
};
/** Place une partie de la page en haut de l'image. */
const top =
  (name: string): Step =>
  (page) =>
    page.getByRole('region', { name, exact: true }).evaluate((region) => {
      scrollTo(0, scrollY + region.getBoundingClientRect().top - 88);
    });

const VISITOR: Screen[] = [
  ['01-connexion', '/login'],
  ['25-market-accueil', '/market'],
  ['26-market-catalogue', '/market/search'],
  ['27-market-boutique', '/market/shops/caba-store-oran'],
  [
    '28-market-produit',
    '/market/search?search=casque',
    (page) => page.getByRole('link', { name: /Casque audio/ }).click(),
  ],
  [
    '29-market-panier',
    '/market/search?search=casque',
    async (page) => {
      for (const product of [/Casque audio/, /Écouteurs sans fil/]) {
        await page.goto(`/market/search?search=${product.source.split(' ')[0]}`);
        await page.getByRole('link', { name: product }).click();
        await page.getByRole('button', { name: 'Ajouter au panier' }).click();
        await page.getByText('Ajouté au panier', { exact: true }).waitFor();
      }
      await page.goto('/market/cart');
      await choose(page.getByLabel('Livraison dans la wilaya'), '31');
    },
  ],
  [
    '30-market-commander',
    '/market/checkout',
    async (page) => {
      await page.getByLabel('Nom et prénom').fill('Yacine Haddad');
      await page.getByLabel('Téléphone').fill('0550 00 40 01');
      await page.getByLabel('Commune').fill('Bir El Djir');
      await page.getByLabel('Adresse', { exact: true }).fill('5, rue des Exemples');
    },
  ],
];

const OWNER: Screen[] = [
  ['02-tableau-de-bord', '/dashboard'],
  ['04-voyages', '/trips'],
  ['05-voyage', '/trips?search=grand', firstLink('/trips')],
  [
    '06-cout-de-revient',
    '/trips?search=grand',
    async (page) => {
      await firstLink('/trips')(page);
      await settled(page);
      await page
        .getByRole('region', { name: 'Coût de revient' })
        .getByText('Détail')
        .first()
        .click();
      await top('Coût de revient')(page);
    },
  ],
  ['07-achats', '/purchases'],
  ['08-achat', '/purchases?search=GBE-8120', firstLink('/purchases')],
  ['09-fournisseurs', '/suppliers'],
  ['10-produits', '/products'],
  ['11-produit', '/products?search=casque', firstLink('/products')],
  ['12-depenses', '/expenses'],
  ['13-change', '/currency-exchange'],
  ['14-stock', '/inventory'],
  ['15-mouvements-de-stock', '/inventory?tab=movements'],
  ['16-ventes', '/sales'],
  ['17-vente', '/sales?payment=partial', firstLink('/sales')],
  ['18-clients', '/customers'],
  ['19-factures', '/invoices'],
  ['20-rentabilite', '/profitability'],
  ['21-rapports', '/reports'],
  ['22-boutique-du-commercant', '/store?tab=listings'],
  ['23-commandes-en-ligne', '/store/orders'],
  ['24-commande', '/store/orders', firstLink('/store/orders')],
];

const ADMIN: Screen[] = [
  ['03-administration', '/admin'],
  ['31-admin-espaces', '/admin/workspaces'],
  ['32-admin-abonnements', '/admin/subscriptions'],
  ['33-admin-caba-market', '/admin/market'],
  ['34-admin-systeme', '/admin/system'],
];

const only = process.env.ONLY;

for (const [as, screens] of [
  ['visiteur', VISITOR],
  ['owner', OWNER],
  ['superadmin', ADMIN],
] as const)
  test(`captures : ${as}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      // Les effets d'apparition donneraient des images à moitié dessinées
      reducedMotion: 'reduce',
      ...(as !== 'visiteur' && { storageState: session(as) }),
    });
    const page = await context.newPage();
    await hideAccounts(page);
    const errors = watchErrors(page);
    for (const [name, path, prepare] of screens) {
      if (only && !name.includes(only)) continue;
      await breathe(page, 40);
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto(path);
      await settled(page);
      await prepare?.(page);
      for (const [width, height] of FORMATS) {
        const folder = resolve(OUTPUT, 'captures', `${width}x${height}`);
        mkdirSync(folder, { recursive: true });
        await page.setViewportSize({ width, height });
        await settled(page);
        if (name === '06-cout-de-revient') await top('Coût de revient')(page);
        else await page.evaluate(() => scrollTo(0, 0));
        // Aucun champ actif ni message passager
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
        const file = resolve(folder, `${name}.png`);
        rmSync(file, { force: true });
        await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
      }
    }
    await context.close();
    if (errors.length) throw new Error(errors.join('\n'));
  });
