import { test } from '@playwright/test';
import { film, hideAccounts, session, settled } from './stage';

/**
 * Sept vidéos, dans l'ordre : chacune part des données de démonstration et y ajoute ce qu'elle montre.
 * Une seule : npx playwright test -c presentation --project=videos -g achat
 */

test('01-presentation-generale', ({ browser }) =>
  film(
    browser,
    '01-presentation-generale',
    {
      title: 'Du voyage à la vente',
      subtitle:
        'Caba Business suit la marchandise importée : achats, frais, coût de revient, stock, ventes et boutique en ligne.',
    },
    { path: '/dashboard', as: 'owner' },
    async (scene) => {
      const { page } = scene;
      const menu = page.getByRole('navigation', { name: 'Navigation principale' });
      const visit = async (name: string) => {
        await scene.say('', 0);
        await scene.click(menu.getByRole('link', { name, exact: true }), 0.2);
        await scene.arrive(0.8);
      };
      await scene.say(
        'Le tableau de bord résume l’activité : chiffre d’affaires, marge, stock.',
        3
      );
      await page.mouse.move(900, 420, { steps: 20 });
      for (let turn = 0; turn < 12; turn++) {
        await page.mouse.wheel(0, 60);
        await scene.pause(0.06);
      }
      await scene.pause(2.2);

      await visit('Voyages');
      await scene.say('Chaque voyage d’achat a son budget, ses achats et ses dépenses.', 2.6);
      await scene.click(page.getByRole('link', { name: /grand réassort/ }), 0.2);
      await scene.arrive(1.5);
      await scene.say('Les frais du voyage se répartissent sur les produits.', 0.4);
      await scene.show(page.getByRole('region', { name: 'Coût de revient' }), 3);

      await visit('Achats');
      await scene.say('Les achats se font en euros, dollars, yuans, livres turques ou dinars.', 3);
      await visit('Stock');
      await scene.say('Le stock est à jour après chaque réception et chaque vente.', 3);
      await visit('Ventes');
      await scene.say('Pour chaque vente : ce qui est payé, ce qui reste dû, le bénéfice.', 3);
      await visit('Rapports');
      await scene.say('Les rapports se lisent à l’écran ou s’exportent en PDF ou en Excel.', 3);
      await visit('Boutique en ligne');
      await scene.say('Les mêmes produits se vendent aussi en ligne, sans rien ressaisir.', 3);
      await scene.open('/market', 0.4);
      await scene.say('Caba Market : la vitrine publique, où les clients commandent.', 3.4);
    }
  ));

test('02-voyage-et-achat', ({ browser }) =>
  film(
    browser,
    '02-voyage-et-achat',
    {
      title: 'Préparer un voyage, enregistrer un achat',
      subtitle: 'Un budget en dinars, des devises changées, une commande chez le fournisseur.',
    },
    { path: '/trips', as: 'owner' },
    async (scene) => {
      const { page } = scene;
      const dialog = page.getByRole('dialog');
      await scene.say('Un nouveau voyage à Istanbul.', 1.2);
      await scene.click(page.getByRole('link', { name: 'Nouveau voyage' }), 0.2);
      await scene.arrive(0.4);
      await scene.type(page.getByLabel('Nom', { exact: true }), 'Istanbul, mode de printemps');
      await scene.choose(page.getByLabel('Pays'), 'TR');
      await scene.type(page.getByLabel('Ville', { exact: true }), 'Istanbul');
      await scene.choose(page.getByLabel('Devise principale'), 'EUR · euro');
      await scene.say('Le budget est en dinars : l’application préviendra s’il est dépassé.', 0.6);
      await scene.type(page.getByLabel('Budget total (DA)'), '1 200 000');
      await scene.click(page.getByRole('button', { name: 'Enregistrer' }), 0.2);
      await page.getByRole('heading', { name: 'Istanbul, mode de printemps' }).waitFor();
      await scene.arrive(1.2);

      await scene.say('On note l’argent changé : 755 400 dinars contre 3 000 euros.', 0.6);
      await scene.click(page.getByRole('button', { name: 'Nouvelle opération' }));
      await scene.type(dialog.getByLabel('Montant remis'), '755 400');
      await scene.type(dialog.getByLabel('Montant reçu'), '3 000');
      await scene.say('Le taux réellement obtenu est calculé, et servira aux achats.', 2.4);
      await scene.click(dialog.getByRole('button', { name: 'Enregistrer' }), 0.4);
      await dialog.waitFor({ state: 'hidden' });
      await scene.arrive(1.4);

      const purchases = page.getByRole('region', { name: 'Achats' });
      await scene.say('Première commande de ce voyage.', 0.4);
      await scene.click(purchases.getByRole('link', { name: 'Nouvel achat' }), 0.2);
      await scene.arrive(0.4);
      await scene.click(page.getByLabel('Fournisseur', { exact: true }), 0.6);
      await scene.click(page.getByRole('option').filter({ hasText: 'Saat' }), 0.6);
      for (const [index, search, name, quantity, price] of [
        [0, 'montre cl', /Montre classique/, '3', '190'],
        [1, 'portefeuille', /Portefeuille/, '2', '236'],
      ] as const) {
        if (index) await scene.click(page.getByRole('button', { name: 'Ajouter un produit' }), 0.4);
        await scene.type(page.getByRole('combobox', { name: `Produit ${index + 1}` }), search);
        await scene.click(page.getByRole('option', { name }), 0.4);
        await scene.type(page.getByLabel('Quantité').nth(index), quantity);
        await scene.type(page.getByLabel('Prix (EUR)').nth(index), price);
      }
      await scene.say('Le total est donné en euros et en dinars, au taux du voyage.', 2.6);
      await scene.click(page.getByRole('button', { name: 'Enregistrer la commande' }), 0.2);
      await page.getByRole('region', { name: 'Marchandise' }).waitFor();
      await scene.arrive(1.4);

      await scene.say('Un acompte au fournisseur.', 0.4);
      const payments = page.getByRole('region', { name: 'Paiements' });
      await scene.click(payments.getByRole('button', { name: 'Ajouter un paiement' }));
      await scene.type(dialog.getByLabel('Montant versé'), '400');
      await scene.choose(dialog.getByLabel('Moyen de paiement'), 'Espèces');
      await scene.click(dialog.getByRole('button', { name: 'Enregistrer' }), 0.4);
      await dialog.waitFor({ state: 'hidden' });
      await settled(page);
      await scene.show(payments, 0.4);
      await scene.say('Ce qui reste à payer est toujours visible.', 3);
    }
  ));

test('03-depenses-et-cout-de-revient', ({ browser }) =>
  film(
    browser,
    '03-depenses-et-cout-de-revient',
    {
      title: 'Dépenses et coût de revient',
      subtitle: 'Combien coûte vraiment une pièce, une fois le transport et la douane payés ?',
    },
    { path: '/trips?search=nouveaut', as: 'owner' },
    async (scene) => {
      const { page } = scene;
      const costs = page.getByRole('region', { name: 'Coût de revient' });
      await scene.click(page.getByRole('link', { name: /nouveautés de printemps/ }), 0.2);
      await scene.arrive(0.8);
      await scene.say('Voyage en cours. Voici le coût actuel de chaque produit.', 0.4);
      await scene.show(costs, 3);

      await scene.say('Une dépense arrive : le fret aérien de la marchandise.', 0.6);
      const expenses = page.getByRole('region', { name: 'Dépenses' });
      await scene.click(expenses.getByRole('link', { name: 'Nouvelle dépense' }), 0.2);
      await scene.arrive(0.4);
      await scene.choose(page.getByLabel('Catégorie'), 'Transport et expédition');
      await scene.type(page.getByLabel('Montant', { exact: true }), '620');
      await scene.type(page.getByLabel('Payé à'), 'Fret aérien groupé');
      await scene.say('Payée en dollars, comptée en dinars au taux du voyage.', 2);
      await scene.click(page.getByRole('button', { name: 'Enregistrer' }), 0.2);
      await page.getByRole('heading', { name: 'Fret aérien groupé' }).waitFor();
      await scene.arrive(0.8);
      const allocation = page.getByRole('region', { name: 'Répartition sur les produits' });
      await scene.say('Elle se répartit d’elle-même, ici selon le poids de chaque produit.', 0.4);
      await scene.show(allocation, 3.4);

      await page.goBack();
      await scene.arrive(0.4);
      await scene.say('Le coût de revient a changé tout seul.', 0.4);
      await scene.show(costs, 1.6);
      await scene.click(costs.getByText('Détail').first(), 0.6);
      await scene.say('Le détail : prix d’achat, transport, hébergement, douane…', 3.4);
      await scene.click(costs.getByRole('button', { name: 'Versions du coût' }), 0.8);
      await scene.say('Chaque ancienne valeur est gardée, avec sa date et sa raison.', 3.6);
      await scene.click(page.getByRole('dialog').getByRole('button', { name: 'Fermer' }), 0.6);
    }
  ));

test('04-stock-et-ventes', ({ browser }) =>
  film(
    browser,
    '04-stock-et-ventes',
    {
      title: 'Stock et ventes',
      subtitle: 'Vendre à crédit, encaisser plus tard, et connaître le bénéfice exact.',
    },
    { path: '/inventory', as: 'owner' },
    async (scene) => {
      const { page } = scene;
      const menu = page.getByRole('navigation', { name: 'Navigation principale' });
      await scene.say('Ce qui est en stock, dépôt par dépôt, et sa valeur.', 2.8);
      await scene.click(page.getByRole('tab', { name: 'Mouvements' }), 0.2);
      await scene.arrive(0.2);
      await scene.say('Chaque entrée et chaque sortie laisse une trace qui ne s’efface pas.', 3);

      await scene.click(menu.getByRole('link', { name: 'Ventes', exact: true }), 0.2);
      await scene.arrive(0.2);
      await scene.say('Une nouvelle vente.', 0.4);
      await scene.click(page.getByRole('link', { name: 'Nouvelle vente' }), 0.2);
      await scene.arrive(0.2);
      await scene.click(page.getByLabel('Client'), 0.6);
      await scene.click(page.getByRole('option').nth(2), 0.6);
      for (const [index, search, name, quantity] of [
        [0, 'poêle', /Poêle/, '12'],
        [1, 'lampe', /Lampe de bureau/, '6'],
      ] as const) {
        if (index) await scene.click(page.getByRole('button', { name: 'Ajouter un produit' }), 0.4);
        await scene.type(page.getByRole('combobox', { name: `Produit ${index + 1}` }), search);
        await scene.click(page.getByRole('option', { name }), 0.4);
        if (!index) {
          await scene.say('Stock, prix habituel et dernier prix consenti sont sous les yeux.', 2.4);
        }
        await scene.type(page.getByLabel('Quantité').nth(index), quantity);
      }
      await scene.say('Le bénéfice s’affiche avant même de confirmer.', 2.8);
      await scene.click(page.getByLabel('Il paie une partie'), 0.4);
      await scene.type(page.getByLabel('Montant reçu'), '30 000');
      await scene.say('Le client paie une partie : le reste devient une créance.', 2.4);
      await scene.click(page.getByRole('button', { name: 'Confirmer la vente' }), 0.2);
      await page.getByRole('region', { name: 'Bénéfice de la vente' }).waitFor();
      await scene.arrive(0.6);
      await scene.say('Le stock est sorti, le bénéfice exact est calculé.', 0.4);
      await scene.show(page.getByRole('region', { name: 'Bénéfice de la vente' }), 2.8);

      await scene.say('Il revient payer le reste.', 0.4);
      const payments = page.getByRole('region', { name: 'Paiements' });
      const dialog = page.getByRole('dialog');
      await scene.click(payments.getByRole('button', { name: 'Encaisser' }), 1);
      await scene.click(dialog.getByRole('button', { name: 'Enregistrer' }), 0.4);
      await dialog.waitFor({ state: 'hidden' });
      await scene.arrive(1.6);

      await scene.say('', 0);
      await scene.click(menu.getByRole('link', { name: 'Stock', exact: true }), 0.2);
      await scene.click(page.getByRole('tab', { name: 'Mouvements' }), 0.2);
      await scene.arrive(0.2);
      await scene.say('Les deux sorties de cette vente sont en tête du journal.', 3.4);
    }
  ));

test('05-publication-d-un-produit', ({ browser }) =>
  film(
    browser,
    '05-publication-d-un-produit',
    {
      title: 'Mettre un produit en vente en ligne',
      subtitle: 'Le produit existe déjà dans le catalogue : il reste à fixer son prix public.',
    },
    { path: '/store', as: 'owner' },
    async (scene) => {
      const { page } = scene;
      await scene.say('La boutique en ligne du commerçant.', 2.4);
      await scene.click(page.getByRole('tab', { name: 'Annonces' }), 0.2);
      await scene.arrive(0.2);
      await scene.say('Ses annonces, avec le stock réellement disponible.', 2.4);
      await scene.click(page.getByRole('link', { name: 'Nouvelle annonce' }), 0.2);
      await scene.arrive(0.4);
      await scene.say('On choisit un produit du catalogue.', 1.2);
      await scene.click(page.getByRole('link', { name: /Coussin décoratif/ }), 0.2);
      await scene.arrive(0.4);
      await scene.say('Le titre, la catégorie et la description que verra le client.', 0.4);
      await scene.type(page.getByLabel('Titre'), 'Coussin décoratif en coton tissé');
      await scene.choose(page.getByLabel('Catégorie'), 'Maison et décoration');
      await scene.type(
        page.getByLabel('Description'),
        'Coton épais, housse amovible et lavable à 30 °C. 45 × 45 cm.'
      );
      await scene.say('Le prix public. Le coût d’achat, lui, ne sort jamais de l’entreprise.', 0.4);
      await scene.type(page.getByLabel('Prix (DA)'), '2 200');
      await scene.type(page.getByLabel('Prix en promotion (DA)'), '1 890');
      await scene.click(page.getByRole('button', { name: 'Enregistrer et mettre en ligne' }), 0.2);
      await page.getByText('En ligne', { exact: true }).first().waitFor();
      await scene.arrive(0.6);
      await scene.say('L’annonce est en ligne.', 2.2);
      await scene.open('/market/search?search=coussin', 0.4);
      await scene.say('Les clients la voient aussitôt sur Caba Market.', 1.6);
      await scene.click(page.getByRole('link', { name: /Coussin décoratif/ }), 0.2);
      await scene.arrive(3);
    }
  ));

test('06-parcours-d-achat', ({ browser }) =>
  film(
    browser,
    '06-parcours-d-achat',
    {
      title: 'Du panier à la livraison',
      subtitle: 'Un client commande sans créer de compte ; la commande devient une vente.',
    },
    { path: '/market' },
    async (scene) => {
      const { page } = scene;
      await scene.say('Le client arrive sur Caba Market.', 2);
      const search = page.getByRole('searchbox', { name: 'Rechercher un produit' });
      await scene.type(search, 'ecouteur');
      await page.keyboard.press('Enter');
      await scene.arrive(0.4);
      await scene.say('La recherche accepte les accents oubliés et les fautes de frappe.', 2.2);
      await scene.click(page.getByRole('link', { name: /Écouteurs sans fil/ }), 0.2);
      await scene.arrive(0.6);
      await scene.choose(page.getByLabel('Livraison dans la wilaya'), '31');
      await scene.say('Le tarif et le délai de livraison, wilaya par wilaya.', 2.4);
      await scene.click(page.getByRole('button', { name: 'Ajouter au panier' }), 1);
      await scene.click(page.getByRole('link', { name: 'Voir le panier' }), 0.2);
      await scene.arrive(1.2);
      await scene.click(page.getByRole('link', { name: 'Commander', exact: true }), 0.2);
      await scene.arrive(0.4);
      await scene.say('Pas de compte à créer. Le paiement se fait à la livraison.', 0.4);
      await scene.type(page.getByLabel('Nom et prénom'), 'Yacine Haddad');
      await scene.type(page.getByLabel('Téléphone'), '0550 00 40 02');
      await scene.type(page.getByLabel('Commune'), 'Bir El Djir');
      await scene.type(page.getByLabel('Adresse', { exact: true }), '5, rue des Exemples');
      await scene.click(page.getByRole('button', { name: 'Confirmer la commande' }), 0.2);
      await page.getByRole('heading', { name: 'Votre commande est envoyée' }).waitFor();
      await scene.arrive(0.4);
      const number = await page.getByText(/^CM-[0-9A-Z]{4}-[0-9A-Z]{4}$/).innerText();
      await scene.say('La commande est envoyée, avec un numéro pour la suivre.', 2.4);
      await scene.click(page.getByRole('link', { name: 'Suivre la commande' }), 0.2);
      await scene.arrive(2);
      const tracking = page.url();

      // Le commerçant prend la suite, dans la même image
      const owner = await page
        .context()
        .browser()
        ?.newContext({ storageState: session('owner') });
      const cookies = (await owner?.cookies()) ?? [];
      await owner?.close();
      await scene.card(
        { title: 'Côté commerçant', subtitle: 'La commande attend sa réponse.' },
        1.8
      );
      await scene.say('', 0);
      await page.context().addCookies(cookies);
      await page.goto(`/store?tab=orders&search=${number}`);
      await settled(page);
      await scene.card(null, 1);
      await scene.say('La commande est arrivée dans sa boutique.', 1.4);
      await scene.click(page.getByRole('listitem').filter({ hasText: number }).getByRole('link'));
      await scene.arrive(0.6);
      await scene.click(page.getByRole('button', { name: 'Accepter' }), 0.2);
      await page.getByRole('button', { name: 'Préparer' }).waitFor();
      await scene.arrive(0.4);
      await scene.say('Acceptée, elle devient une vente et la pièce sort du stock.', 2.6);
      await scene.click(page.getByRole('button', { name: 'Autre étape' }), 0.5);
      await scene.click(page.getByRole('menuitem', { name: 'Marquer livrée' }), 0.8);
      const dialog = page.getByRole('dialog');
      await scene.say('Livrée et encaissée en une seule fois.', 1.4);
      await scene.click(dialog.getByRole('button', { name: 'Marquer livrée' }), 0.4);
      await page.getByText('Payée', { exact: true }).first().waitFor();
      await scene.arrive(1.6);
      // Le lien secret de l'acheteur, clé comprise, sans la session du commerçant
      await scene.say('', 0);
      await page.context().clearCookies();
      await scene.open(tracking, 0.4);
      await scene.say('Le client suit chaque étape depuis son lien.', 3.4);
    }
  ));

test('07-administration', ({ browser }) =>
  film(
    browser,
    '07-administration',
    {
      title: 'Administrer la plateforme',
      subtitle:
        'Le SuperAdmin gère les comptes et la vitrine, sans entrer dans les affaires des commerçants.',
    },
    { path: '/admin', as: 'superadmin' },
    async (scene) => {
      const { page } = scene;
      await hideAccounts(page);
      const visit = async (path: string, text: string, seconds = 3) => {
        await scene.say('', 0);
        await scene.click(page.locator(`a[href="${path}"]`), 0.2);
        await scene.arrive(0.2);
        await scene.say(text, seconds);
      };
      await scene.say('L’état de la plateforme en un écran.', 3);
      await visit('/admin/workspaces', 'Chaque entreprise a son espace, isolé des autres.');
      await visit('/admin/users', 'Les comptes : rôles, suspension, sessions ouvertes.');
      await visit('/admin/subscriptions', 'Les abonnements et leur échéance.');
      await visit(
        '/admin/payments',
        'Les paiements se vérifient à la main : aucun paiement automatique.'
      );
      await visit('/admin/market', 'Caba Market : boutiques et annonces à accepter ou à retirer.');
      await visit('/admin/logs', 'Chaque action d’administration est inscrite au journal.');
      await visit(
        '/admin/system',
        'Base, envois et sauvegardes : tout ce qui doit fonctionner.',
        3.4
      );
    }
  ));
