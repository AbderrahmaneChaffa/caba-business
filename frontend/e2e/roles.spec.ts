import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { login, shot, watchErrors } from './helpers';

/**
 * Ce que chaque rôle voit et peut faire, avec les comptes créés par « php artisan demo:setup ».
 * E2E_DEMO_FILE désigne le fichier local des mots de passe ; sans lui, ces parcours sont ignorés.
 */
const FILE = process.env.E2E_DEMO_FILE ?? '';
const accounts = new Map(
  existsSync(FILE)
    ? [...readFileSync(FILE, 'utf8').matchAll(/(\S+)@demo\.caba\.test\s+\| (.+)/g)].map(
        ([, role, password]) => [role as string, (password as string).trim()]
      )
    : []
);

interface Access {
  menu: string[];
  /** Page, bouton ou lien, et les rôles qui doivent le voir. */
  actions: Record<string, boolean>;
  /** Pages absentes du menu : leur adresse directe doit être refusée. */
  refused: string[];
}

const ALL = [
  'Voyages',
  'Achats',
  'Fournisseurs',
  'Produits',
  'Taux de change',
  'Opérations de change',
  'Données de base',
];
const ROLES: Record<string, Access> = {
  owner: {
    menu: ALL,
    refused: [],
    actions: {
      '/trips > Nouveau voyage': true,
      '/trips/DEMO-DXB > Supprimer': true,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/exchange-rates > Ajouter un taux': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A2 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
    },
  },
  admin: {
    menu: ALL,
    refused: [],
    actions: {
      '/trips > Nouveau voyage': true,
      '/trips/DEMO-DXB > Supprimer': true,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/exchange-rates > Ajouter un taux': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A2 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
    },
  },
  manager: {
    menu: ALL,
    refused: [],
    actions: {
      '/trips > Nouveau voyage': true,
      '/trips/DEMO-DXB > Modifier': true,
      '/trips/DEMO-DXB > Supprimer': false,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A2 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
    },
  },
  staff: {
    menu: ALL,
    refused: [],
    actions: {
      '/trips > Nouveau voyage': false,
      '/trips/DEMO-DXB > Modifier': false,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/exchange-rates > Ajouter un taux': false,
      '/currency-exchange > Nouvelle opération': false,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A2 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': false,
    },
  },
  accountant: {
    menu: ['Voyages', 'Achats', 'Taux de change', 'Opérations de change', 'Données de base'],
    refused: ['/suppliers', '/products'],
    actions: {
      '/trips > Nouveau voyage': false,
      '/trips/DEMO-DXB > Modifier': false,
      '/exchange-rates > Ajouter un taux': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': false,
      '/purchases/DEMO-A2 > Réceptionner': false,
      '/purchases/DEMO-A2 > Modifier': false,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
    },
  },
};

/** Une page est prête quand son titre est là et qu'aucun bloc n'est encore en chargement. */
async function ready(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.skeleton')).toHaveCount(0);
}

for (const [role, { menu, actions, refused }] of Object.entries(ROLES)) {
  test(`rôle ${role} : menu, actions et pages refusées`, async ({ page }) => {
    test.skip(!accounts.has(role), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await page.goto('/login');
    await login(page, `${role}@demo.caba.test`, accounts.get(role));
    const links = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(links.getByRole('link', { name: 'Données de base' })).toBeVisible();
    // Après « Mon profil » viennent les modules à venir, les mêmes pour tous
    const shown = await links.getByRole('link').allInnerTexts();
    expect(shown.slice(0, shown.indexOf('Mon profil'))).toEqual(['Tableau de bord', ...menu]);

    let current = '';
    for (const [target, visible] of Object.entries(actions)) {
      const [path = '', name = ''] = target.split(' > ');
      if (path !== current) {
        const [, module, code] = path.split('/');
        await links.locator(`a[href="/${module}"]`).click();
        await ready(page);
        if (code)
          await page
            .getByRole('row', { name: new RegExp(code) })
            .getByRole('link')
            .click();
        await ready(page);
        current = path;
      }
      const action = page
        .getByRole('main')
        .getByRole('button', { name, exact: true })
        .or(page.getByRole('main').getByRole('link', { name, exact: true }));
      await expect(action, `${role} : ${target}`).toHaveCount(visible ? 1 : 0);
    }
    await shot(page, `50-role-${role}`);

    for (const path of refused) {
      await page.goto(path);
      await expect(page.getByText('Votre rôle ne donne pas accès à cette page.')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
