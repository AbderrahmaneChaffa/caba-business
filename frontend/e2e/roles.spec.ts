import { expect, test } from '@playwright/test';
import { breathe, demoAccounts, loginAs, ready, shot, watchErrors } from './helpers';

/** Ce que chaque rôle voit et peut faire, avec les comptes créés par « php artisan demo:setup ». */
interface Access {
  menu: string[];
  /** Page, puis bouton, lien ou bloc, et si le rôle doit le voir. */
  actions: Record<string, boolean>;
  /** Pages absentes du menu : leur adresse directe doit être refusée. */
  refused: string[];
}

const ALL = [
  'Assistant',
  'Voyages',
  'Achats',
  'Dépenses',
  'Ventes',
  'Boutique en ligne',
  'Factures',
  'Clients',
  'Rentabilité',
  'Rapports',
  'Fournisseurs',
  'Produits',
  'Stock',
  'Taux de change',
  'Opérations de change',
  'Données de base',
  'Équipe',
];
const ROLES: Record<string, Access> = {
  owner: {
    menu: [...ALL, 'Abonnement', 'Hors connexion', 'Paramètres'],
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
      '/purchases/DEMO-A3 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
      '/purchases/DEMO-A1 > Coût de revient': true,
      '/purchases/DEMO-A2 > Rouvrir': true,
      '/inventory > Corriger le stock': true,
      '/inventory > Transférer': true,
      '/inventory > Valeur': true,
      '/inventory/MONTRE > Fiche du produit': true,
      '/expenses > Nouvelle dépense': true,
      '/expenses/DEMO-D7 > Approuver': true,
      '/expenses/DEMO-D7 > Modifier': true,
      '/expenses/DEMO-D7 > Modifier la répartition': true,
      '/expenses/DEMO-D7 > Supprimer': true,
      '/sales > Nouvelle vente': true,
      '/sales/DEMO-V1 > Rouvrir': true,
      '/sales/DEMO-V1 > Reprendre de la marchandise': true,
      '/sales/DEMO-V1 > Bénéfice de la vente': true,
      '/sales/DEMO-V1 > Facture et documents': true,
      '/sales/DEMO-V2 > Bon de livraison (PDF)': true,
      '/sales/DEMO-V2 > Faire la facture': true,
      '/sales/DEMO-V3 > Encaisser': true,
      '/sales/DEMO-V5 > Reprendre la vente': true,
      '/sales/DEMO-V5 > Supprimer': true,
      '/store > Annonces': true,
      '/store > Réglages': true,
      '/store > Tarifs de livraison': true,
      '/customers > Nouveau client': true,
      '/customers/C-BARAKA > Modifier': true,
      '/trips/DEMO-IST > Rentabilité': true,
      '/products/MONTRE > Prix de vente': true,
      '/profitability > Résultat': true,
      '/profitability/MONTRE > Vos prix': true,
      '/profitability/MONTRE > Enregistrer mes prix': true,
      '/reports > Résultat par mois': true,
      '/reports > Trésorerie': true,
      '/reports > Ventes': true,
      '/reports > Produits': true,
      '/reports > Tout exporter': true,
      '/team > Inviter une personne': true,
      '/subscriptions > Paiements': true,
      '/subscriptions > Choisir pour la suite Pro': true,
    },
  },
  admin: {
    menu: [...ALL, 'Abonnement', 'Hors connexion', 'Paramètres'],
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
      '/purchases/DEMO-A3 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
      '/purchases/DEMO-A1 > Coût de revient': true,
      '/purchases/DEMO-A2 > Rouvrir': true,
      '/inventory > Corriger le stock': true,
      '/inventory > Transférer': true,
      '/inventory > Valeur': true,
      '/inventory/MONTRE > Fiche du produit': true,
      '/expenses > Nouvelle dépense': true,
      '/expenses/DEMO-D7 > Approuver': true,
      '/expenses/DEMO-D7 > Modifier': true,
      '/expenses/DEMO-D7 > Modifier la répartition': true,
      '/expenses/DEMO-D7 > Supprimer': true,
      '/sales > Nouvelle vente': true,
      '/sales/DEMO-V1 > Rouvrir': true,
      '/sales/DEMO-V1 > Reprendre de la marchandise': true,
      '/sales/DEMO-V1 > Bénéfice de la vente': true,
      '/sales/DEMO-V1 > Facture et documents': true,
      '/sales/DEMO-V2 > Bon de livraison (PDF)': true,
      '/sales/DEMO-V2 > Faire la facture': true,
      '/sales/DEMO-V3 > Encaisser': true,
      '/sales/DEMO-V5 > Reprendre la vente': true,
      '/sales/DEMO-V5 > Supprimer': true,
      '/store > Annonces': true,
      '/store > Réglages': true,
      '/store > Tarifs de livraison': true,
      '/customers > Nouveau client': true,
      '/customers/C-BARAKA > Modifier': true,
      '/trips/DEMO-IST > Rentabilité': true,
      '/products/MONTRE > Prix de vente': true,
      '/profitability > Résultat': true,
      '/profitability/MONTRE > Vos prix': true,
      '/profitability/MONTRE > Enregistrer mes prix': true,
      '/reports > Résultat par mois': true,
      '/reports > Trésorerie': true,
      '/reports > Ventes': true,
      '/reports > Produits': true,
      '/reports > Tout exporter': true,
      '/team > Inviter une personne': true,
      '/subscriptions > Paiements': true,
      '/subscriptions > Choisir pour la suite Pro': false,
    },
  },
  manager: {
    menu: [...ALL, 'Abonnement', 'Hors connexion'],
    refused: ['/settings'],
    actions: {
      '/trips > Nouveau voyage': true,
      '/trips/DEMO-DXB > Modifier': true,
      '/trips/DEMO-DXB > Supprimer': false,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A3 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
      '/purchases/DEMO-A1 > Coût de revient': true,
      '/purchases/DEMO-A2 > Rouvrir': true,
      '/inventory > Corriger le stock': true,
      '/inventory > Transférer': true,
      '/inventory > Valeur': true,
      '/inventory/MONTRE > Fiche du produit': true,
      '/expenses > Nouvelle dépense': true,
      '/expenses/DEMO-D7 > Approuver': false,
      '/expenses/DEMO-D7 > Modifier': true,
      '/expenses/DEMO-D7 > Modifier la répartition': true,
      '/expenses/DEMO-D7 > Supprimer': false,
      '/sales > Nouvelle vente': true,
      '/sales/DEMO-V1 > Rouvrir': true,
      '/sales/DEMO-V1 > Reprendre de la marchandise': true,
      '/sales/DEMO-V1 > Bénéfice de la vente': true,
      '/sales/DEMO-V1 > Facture et documents': true,
      '/sales/DEMO-V2 > Bon de livraison (PDF)': true,
      '/sales/DEMO-V2 > Faire la facture': true,
      '/sales/DEMO-V3 > Encaisser': true,
      '/sales/DEMO-V5 > Reprendre la vente': true,
      '/sales/DEMO-V5 > Supprimer': false,
      '/store > Annonces': true,
      '/store > Réglages': false,
      '/store > Tarifs de livraison': false,
      '/customers > Nouveau client': true,
      '/customers/C-BARAKA > Modifier': true,
      '/trips/DEMO-IST > Rentabilité': true,
      '/products/MONTRE > Prix de vente': true,
      '/profitability > Résultat': true,
      '/profitability/MONTRE > Vos prix': true,
      '/profitability/MONTRE > Enregistrer mes prix': true,
      '/reports > Résultat par mois': true,
      '/reports > Trésorerie': true,
      '/reports > Ventes': true,
      '/reports > Produits': true,
      '/reports > Tout exporter': true,
      '/team > Inviter une personne': false,
      '/subscriptions > Paiements': true,
      '/subscriptions > Choisir pour la suite Pro': false,
    },
  },
  staff: {
    menu: [...ALL.filter((name) => name !== 'Rentabilité'), 'Hors connexion'],
    refused: ['/settings', '/profitability', '/subscriptions'],
    actions: {
      '/trips > Nouveau voyage': false,
      '/trips/DEMO-DXB > Modifier': false,
      '/suppliers > Nouveau fournisseur': true,
      '/products > Nouveau produit': true,
      '/exchange-rates > Ajouter un taux': false,
      '/currency-exchange > Nouvelle opération': false,
      '/purchases > Nouvel achat': true,
      '/purchases/DEMO-A2 > Réceptionner': true,
      '/purchases/DEMO-A3 > Modifier': true,
      '/purchases/DEMO-A2 > Ajouter un paiement': false,
      '/purchases/DEMO-A1 > Coût de revient': false,
      '/purchases/DEMO-A2 > Rouvrir': true,
      '/inventory > Corriger le stock': false,
      '/inventory > Transférer': false,
      '/inventory > Valeur': false,
      '/inventory/MONTRE > Fiche du produit': true,
      '/expenses > Nouvelle dépense': true,
      '/expenses/DEMO-D7 > Approuver': false,
      '/expenses/DEMO-D7 > Modifier': true,
      '/expenses/DEMO-D7 > Modifier la répartition': false,
      '/expenses/DEMO-D7 > Supprimer': false,
      '/sales > Nouvelle vente': true,
      '/sales/DEMO-V1 > Rouvrir': true,
      '/sales/DEMO-V1 > Reprendre de la marchandise': false,
      '/sales/DEMO-V1 > Bénéfice de la vente': false,
      '/sales/DEMO-V1 > Facture et documents': true,
      '/sales/DEMO-V2 > Bon de livraison (PDF)': true,
      '/sales/DEMO-V2 > Faire la facture': false,
      '/sales/DEMO-V3 > Encaisser': false,
      '/sales/DEMO-V5 > Reprendre la vente': true,
      '/sales/DEMO-V5 > Supprimer': false,
      '/store > Annonces': false,
      '/store > Réglages': false,
      '/store > Tarifs de livraison': false,
      '/customers > Nouveau client': true,
      '/customers/C-BARAKA > Modifier': true,
      '/trips/DEMO-IST > Rentabilité': false,
      '/products/MONTRE > Prix de vente': false,
      '/reports > Résultat par mois': false,
      '/reports > Trésorerie': false,
      '/reports > Ventes': true,
      '/reports > Produits': true,
      '/reports > Tout exporter': false,
      '/team > Inviter une personne': false,
    },
  },
  accountant: {
    menu: [
      'Voyages',
      'Achats',
      'Dépenses',
      'Ventes',
      'Boutique en ligne',
      'Factures',
      'Clients',
      'Rentabilité',
      'Rapports',
      'Stock',
      'Taux de change',
      'Opérations de change',
      'Données de base',
      'Équipe',
    ],
    refused: ['/assistant', '/suppliers', '/products', '/offline', '/settings', '/subscriptions'],
    actions: {
      '/trips > Nouveau voyage': false,
      '/trips/DEMO-DXB > Modifier': false,
      '/exchange-rates > Ajouter un taux': true,
      '/currency-exchange > Nouvelle opération': true,
      '/purchases > Nouvel achat': false,
      '/purchases/DEMO-A2 > Réceptionner': false,
      '/purchases/DEMO-A3 > Modifier': false,
      '/purchases/DEMO-A2 > Ajouter un paiement': true,
      '/purchases/DEMO-A1 > Coût de revient': true,
      '/purchases/DEMO-A2 > Rouvrir': false,
      '/inventory > Corriger le stock': false,
      '/inventory > Transférer': false,
      '/inventory > Valeur': true,
      '/inventory/MONTRE > Fiche du produit': false,
      '/expenses > Nouvelle dépense': false,
      '/expenses/DEMO-D7 > Approuver': true,
      '/expenses/DEMO-D7 > Modifier': false,
      '/expenses/DEMO-D7 > Modifier la répartition': true,
      '/expenses/DEMO-D7 > Supprimer': false,
      '/sales > Nouvelle vente': false,
      '/sales/DEMO-V1 > Rouvrir': false,
      '/sales/DEMO-V1 > Reprendre de la marchandise': false,
      '/sales/DEMO-V1 > Bénéfice de la vente': true,
      '/sales/DEMO-V1 > Facture et documents': true,
      '/sales/DEMO-V2 > Bon de livraison (PDF)': true,
      '/sales/DEMO-V2 > Faire la facture': true,
      '/sales/DEMO-V3 > Encaisser': true,
      '/sales/DEMO-V5 > Reprendre la vente': false,
      '/sales/DEMO-V5 > Supprimer': false,
      '/store > Annonces': false,
      '/store > Réglages': false,
      '/store > Tarifs de livraison': false,
      '/customers > Nouveau client': false,
      '/customers/C-BARAKA > Modifier': false,
      '/trips/DEMO-IST > Rentabilité': true,
      '/profitability > Résultat': true,
      '/profitability/MONTRE > Vos prix': true,
      '/profitability/MONTRE > Enregistrer mes prix': false,
      '/reports > Résultat par mois': true,
      '/reports > Trésorerie': true,
      '/reports > Ventes': true,
      '/reports > Produits': false,
      '/reports > Tout exporter': true,
      '/team > Inviter une personne': false,
    },
  },
};

/** Lignes de liste reconnues à autre chose que leur code. */
const ROWS: Record<string, string> = { 'DEMO-D7': 'Taxi, visite de fournisseurs' };
/** Onglet qui contient ces lignes, quand ce n'est pas le premier. */
const TABS: Record<string, string> = { profitability: 'Prix de vente' };

for (const [role, { menu, actions, refused }] of Object.entries(ROLES)) {
  test(`rôle ${role} : menu, actions et pages refusées`, async ({ page }) => {
    test.skip(!demoAccounts.has(role), 'E2E_DEMO_FILE absent : lancer « php artisan demo:setup »');
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await loginAs(page, role);
    const links = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(links.getByRole('link', { name: 'Données de base' })).toBeVisible();
    // Le nom de la rubrique, sans la pastille « Bientôt » d'une fonction pas encore ouverte
    const shown = (await links.getByRole('link').allInnerTexts()).map(
      (text) => text.split('\n')[0]
    );
    expect(shown.slice(0, shown.indexOf('Mon profil'))).toEqual(['Tableau de bord', ...menu]);

    let current = '';
    for (const [target, visible] of Object.entries(actions)) {
      const [path = '', name = ''] = target.split(' > ');
      if (path !== current) {
        const [, module, code] = path.split('/');
        await breathe(page, 20);
        await links.locator(`a[href="/${module}"]`).click();
        await ready(page);
        // Les commandes en ligne des autres parcours repoussent ces ventes en page suivante
        if (code?.startsWith('DEMO-V')) await page.goto(`/${module}?search=${code}`);
        const tab = code && TABS[module ?? ''];
        if (tab) await page.getByRole('tab', { name: tab }).click();
        if (code)
          await page
            .getByRole('row', { name: new RegExp(ROWS[code] ?? code) })
            .getByRole('link')
            .click();
        await ready(page);
        current = path;
      }
      const action = page
        .getByRole('main')
        .getByRole('button', { name, exact: true })
        .or(page.getByRole('main').getByRole('link', { name, exact: true }))
        .or(page.getByRole('main').getByRole('tab', { name, exact: true }))
        .or(page.getByRole('main').getByRole('region', { name, exact: true }));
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
