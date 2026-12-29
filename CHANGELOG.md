# Caba Business - Changelog

**Format:** Based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)  
**Versioning:** [Semantic Versioning](https://semver.org/spec/v2.0.0.html)

---

## [1.3.0] - 2026-12-29 (démonstration, présentation, préparation du serveur)

Rien n'est en ligne. [Rapport d'audit](docs/audit/AUDIT_1.3.0.md).

### Ajouté
- **Une entreprise de démonstration complète**, Caba Store Oran : onze mois d'activité, de 8 voyages à 30 commandes en ligne. `demo:install` l'installe, `--reset` la remet à zéro sans toucher aux autres espaces. Refusée en production. [Mode d'emploi](docs/DEMONSTRATION.md).
- **Quatre environnements séparés** : développement, démonstration, préproduction, production. Chacun a sa base, ses secrets et ses sauvegardes. [Tableau](docs/ENVIRONMENTS.md).
- **Dossier de présentation** : 34 écrans en trois formats, sept vidéos, scénarios et page HTML autonome. [Dossier](docs/presentation/README.md).
- **Guide d'hébergement gratuit**, en 12 étapes, avec ses limites et ses risques. [Guide](docs/DEPLOYMENT_GUIDE_FREE.md).
- Application essayée en entier sur l'architecture ARM64, sous émulation.

### Modifié
- Chaque déploiement reprend les images de base et leurs correctifs de sécurité.
- L'interface se construit une seule fois pour tous les processeurs.
- Le port de développement 5173 n'est plus joignable que de cet ordinateur.

### Corrigé
- **Photos JPEG refusées par l'image de production** : il lui manquait une extension.
- **Journaux de production invisibles** : une erreur ne laissait aucune trace.
- **Administration > Système** tombait en erreur avec les images de production.
- PHP refusait de démarrer avec moins de 12 requêtes simultanées, réglage d'un petit serveur.
- Sur ARM64, une requête sur dix pouvait bloquer.
- Une restauration ratée laissait le site arrêté. Une base venue d'un ordinateur de développement ne se restaurait pas.
- Accueil de Caba Market sur téléphone : « électroménager » était coupé au milieu du mot.
- **Serveur de développement** (`http://localhost:5173`) : il affichait « The `border-market-500` class does not exist » parce qu'il gardait les anciennes couleurs en mémoire. La configuration de Tailwind passe en `.cjs` et se recharge désormais sans redémarrage. La version compilée n'était pas touchée.

### Sécurité
- Zod 4, Vite 6 et Vitest 4 : `npm audit` passe de 13 alertes à 0.
- Images de production : de 65 failles hautes ou critiques à 0 selon Trivy.

---

## [1.2.0] - 2026-12-28 (Caba Market)

La vitrine publique reste fermée tant que l'administration ne l'ouvre pas. [Conception](docs/CABA_MARKET.md).

### Ajouté
- **Boutique en ligne** dans l'espace du commerçant : nom, adresse web, logo, bannière, coordonnées, livraison, retrait, et un tarif par wilaya livrée. L'écran liste ce qui manque avant de demander l'ouverture.
- **Annonces** : un produit du catalogue se met en vente en ligne sans être ressaisi. Titre, description, caractéristiques, prix public, promotion datée, variantes, quantité maximale.
- **Photos des produits**, redessinées par le serveur : l'original et sa position GPS ne sont pas gardés.
- **Vitrine publique** à l'adresse `/market` : accueil, catégories, promotions, nouveautés, boutiques, fiches produit avec le tarif de livraison de la wilaya choisie. Français, arabe et anglais, téléphone, tablette et ordinateur.
- **Recherche** qui accepte les accents oubliés et les fautes de frappe, filtres par catégorie, prix, disponibilité et promotion, tris. L'adresse d'une recherche se partage.
- **Panier et commande sans compte**, livraison ou retrait, paiement en espèces. Un panier de plusieurs boutiques crée une commande pour chacune.
- **Suivi de commande** par un lien secret, ou par le numéro et le téléphone. L'acheteur peut annuler tant que la boutique n'a pas répondu.
- **Commandes** dans l'espace du commerçant : accepter, refuser, préparer, expédier avec le numéro de colis, remettre et encaisser. Une commande acceptée devient une vente, sans ressaisie.
- **À encaisser** : les commandes livrées dont l'argent n'est pas encore arrivé, avec ce qu'il manque.
- **Réservation du stock** : les pièces d'une commande en attente ne peuvent plus être vendues ailleurs. Une commande sans réponse s'annule après le délai réglé par l'administration.
- **Compte d'acheteur**, facultatif : inscription sur Caba Market sans espace de travail, historique des commandes, adresses enregistrées, commande préremplie. Une commande passée sans compte peut y être ajoutée.
- E-mails à l'acheteur à chaque étape utile, notification et e-mail au commerçant pour une nouvelle commande.
- Les ventes disent leur origine et se filtrent : vente directe ou Caba Market. Le stock montre ce qui est réservé en ligne.
- **Réclamations** : l'acheteur d'une commande acceptée explique son problème ; la boutique et l'administration lui répondent dans le même échange.
- **Signalements** : tout visiteur peut signaler une annonce ou une boutique à l'administration.
- **Administration de Caba Market** : boutiques et annonces à accepter, suspendre, retirer ou rétablir, commandes sans coordonnées d'acheteur, réclamations et signalements, catégories, ouverture au public et chiffres globaux. Les comptes d'acheteurs se filtrent à part.
- `demo:setup` crée une boutique fictive avec quatre annonces.
- Trois droits : gérer la boutique, gérer les annonces, traiter les commandes en ligne.
- Documents : [guide d'utilisation](docs/GUIDE_UTILISATEUR.md), [architecture](docs/ARCHITECTURE.md), [schéma de la base](docs/SCHEMA.md), [API](docs/API.md).

### Modifié
- **Pages plus légères.** Seule la langue affichée se télécharge, au lieu des trois. Un visiteur de Caba Market ne reçoit plus l'application du commerçant.
- Les pages publiques ne bougent plus pendant leur chargement.

### Corrigé
- **Les ventes, achats et dépenses d'un même jour s'affichaient dans le désordre**, à l'écran et dans les rapports. Ils se suivent maintenant dans l'ordre de leur saisie.
- Deux filtres choisis très vite dans une liste : le premier n'est plus perdu.
- Le résumé du matin n'écrivait pas de phrase pour une décision de l'administration sur une boutique ou une annonce.
- Changer de dépôt par défaut met à jour les quantités vendues en ligne.
- Sur téléphone, le filtre choisi d'une liste ne reste plus caché au bord de l'écran.
- Edge n'affiche plus un second bouton « œil » dans les champs de mot de passe.

### Sécurité
- Une portée « visiteur » dans PostgreSQL : coûts, achats, voyages, fournisseurs, marges et ventes n'y existent pas, même si le code les demandait par erreur.
- Une portée « acheteur » : la base ne montre à un compte que ses propres commandes et adresses.
- La base cache à une boutique les signalements qui la visent.
- Le serveur recalcule chaque prix au moment de la commande. Un prix modifié dans le navigateur n'a aucun effet.
- Sans son lien, une commande demande le numéro et le téléphone, avec un nombre d'essais limité.
- Trois bibliothèques PHP mises à leur version corrigée le jour de la parution des avis : `egulias/email-validator` 4.0.7, `league/commonmark` 2.12.0, `masterminds/html5` 2.14.0. En développement : `docker compose exec php-fpm composer install`.

## [1.1.0] - 2026-12-28 (sélections, fonctions d'IA annoncées)

### Modifié
- **Listes et dates.** Toutes les listes déroulantes et tous les calendriers sont remplacés : recherche dans les longues listes, drapeaux et symboles, clavier, ouverture en bas de l'écran sur téléphone, arabe et thème sombre. Les règles de validation, l'API et les données n'ont pas changé. [Guide des composants](docs/COMPOSANTS.md).
- Une date se tape (`28/12/2026`, `28122026`, `28/12`) ou se choisit dans le calendrier.
- **Les fonctions d'IA sont annoncées « Bientôt disponible »** tant qu'aucune clé valable n'est fournie. Aucun appel ne part, aucune saisie n'est bloquée. Elles s'ouvrent seules quand une clé est renseignée.

### Ajouté
- Bibliothèque de composants de sélection, réutilisée par les nouveaux modules.
- Essai de chaque liste de douze pages sur ordinateur, tablette et téléphone.

### Bibliothèques
- Ajoutées : Radix Select et Popover, `cmdk`, `react-day-picker`, et les drapeaux en SVG. Les autres paquets Radix passent à la même famille de versions, pour n'en garder qu'une copie.
- En développement : `docker compose exec vite npm ci`.

## [1.0.0] - 2026-12-28 (phase 14 : production)

### Ajouté
- Installation en production : HTTPS automatique, mise à jour et retour à la version précédente en une commande. [Guide](docs/MISE_EN_PRODUCTION.md).
- Sauvegardes chiffrées toutes les 30 minutes, essai de restauration chaque jour, restauration en une commande.
- Surveillance : e-mail d'alerte, dates des sauvegardes et état des services de fond dans Administration > Système, adresse `/api/v1/health/watch` pour un service extérieur.
- Contrôles automatiques sur GitHub : tests, bibliothèques, recherche de secrets, déploiement complet et restauration.

### Modifié
- **Il faut se reconnecter une fois** après cette mise à jour : la session change de place (voir Sécurité).
- 120 demandes par minute et par personne, au lieu de 60 : une saisie rapide atteignait la limite.
- La page des tarifs n'annonce plus deux fonctions qui n'existent pas : analyses avancées et accès à l'API.
- Laravel 13.49, React Router 7, PDF.js 6. Douze paquets PHP et vingt paquets JavaScript inutilisés retirés.

### Corrigé
- Une mise en ligne ne remet plus les prix, limites et réglages de l'administration à leur valeur d'origine.
- Une adresse contenant un identifiant mal formé répond « introuvable » au lieu d'une erreur interne.
- Plusieurs personnes derrière la même adresse mobile ne se bloquent plus à la connexion.

### Sécurité
- La session est dans un cookie que le code de la page ne peut pas lire, au lieu du stockage du navigateur.
- PostgreSQL refuse lui-même les lignes d'une autre entreprise, même si l'application oubliait de filtrer.
- Le navigateur refuse tout script qui ne vient pas du site. Les polices ne sont plus demandées à Google.
- 32 failles signalées dans les bibliothèques PHP corrigées. Une reste dans zod 3, sans effet sur les autres utilisateurs.

### Retiré
- Fichiers d'un ancien projet de déploiement, jamais fonctionnels : `scripts/deploy.ps1`, `.env.staging.example`, `docker/node/Dockerfile.prod`, `docker/nginx/conf.d/prod.conf`.
- Pages et routes que rien n'appelait : `routes/web.php`, `routes/sanctum.php`, Telescope.

### Migration
- `2026_12_29_100000_isolate_workspaces_in_database` : règles d'accès ajoutées aux tables. Aucune donnée modifiée.
- En développement : `docker compose run --rm composer`, puis `docker compose restart php-fpm queue-worker scheduler`.

---

## [0.19.0] - 2026-12-28 (phase 13 : hors connexion et notifications)

### Ajouté
- Achats et dépenses saisis sans connexion, avec leurs photos. Ils restent sur l'appareil et partent dès que le réseau revient.
- Page « Hors connexion » : saisies en attente, refusées avec leur raison, en conflit avec le serveur, ou envoyées.
- Notifications : dépense à approuver, décision sur une dépense, ventes en retard, achats attendus, stock bas, nouveau membre, demande du support, abonnement. Chacun reçoit celles que son rôle lui permet de lire.
- Choix par événement : dans l'application, par e-mail (un seul message par jour), ou pas du tout.
- « Relancer » un client en retard : message WhatsApp, SMS ou e-mail rédigé d'avance, que le commerçant envoie lui-même.
- Filtre « En retard » dans les achats.
- Icône et raccourcis pour l'application installée.

### Modifié
- Une page qui demande une connexion le dit, au lieu de charger sans fin.
- Se déconnecter avec des saisies non envoyées affiche un avertissement.

### Corrigé
- Un double appui ou une réponse perdue ne crée plus de doublon : achats, dépenses, ventes, paiements, retours, réceptions, change, corrections et transferts de stock.
- Double authentification remplacée par un nouveau téléphone : le premier code n'est plus refusé à tort.
- En arabe, un code et un montant voisins ne se mélangent plus, et un seul mot désigne un voyage partout.

### Sécurité
- Rien n'est gardé sur l'appareil sans « Se souvenir de moi », hors saisies en attente. Les listes s'effacent à la déconnexion.
- Une saisie envoyée après coup passe par tous les contrôles : droits, offre, espace.

### Migration
- `2026_12_28_160000_create_notifications_and_idempotency_keys` : deux tables et une colonne ajoutées. Aucune donnée modifiée.
- Le planificateur lance `notifications:daily` toutes les heures.

---

## [0.18.0] - 2026-12-28 (phase 12 : abonnements)

### Ajouté
- Page « Abonnement » : offre en cours, consommation, offres avec le montant exact à payer, historique des paiements.
- Paiement par virement : compte à créditer, motif à recopier, envoi du justificatif, suivi jusqu'à la réponse.
- Renouvellement, passage à une offre plus grande ou plus petite, retour à l'offre gratuite. Les jours déjà payés sont déduits.
- Administration : page « Paiements » pour vérifier un virement, montants reçus par mois et par offre, espaces non payés, compte à créditer dans les réglages.
- Rappels par e-mail avant et après la fin d'un essai ou d'une période payée.
- Droits « Voir l'abonnement et les paiements » et « Payer et changer d'offre » dans l'écran des rôles.
- Comptes de démonstration : paiements fictifs dans chaque état.

### Modifié
- **Un essai fini ne ferme plus l'espace** : tout se lit et s'exporte, mais rien ne s'enregistre. Un bandeau l'explique sur chaque page.
- Une période payée dépassée laisse 7 jours avant la lecture seule.
- L'enregistrement d'une opération de change demande une offre qui la comprend, donc pas l'offre gratuite.
- La page des tarifs n'annonce plus deux fonctions qui n'existent pas (analyses avancées, accès API).
- La modification d'une offre ne montre plus que les réglages qui ont un effet.
- La liste des modules à venir disparaît : ils sont tous ouverts.

### Sécurité
- Le montant d'un paiement est calculé par le serveur ; ce que le navigateur envoie est ignoré.
- Les justificatifs sont hors du site public, lisibles par l'espace concerné et par l'administration seulement.
- Le compte bancaire de la plateforme n'est montré qu'aux commerçants connectés.

### Migration
- `2026_12_28_110000_prepare_subscriptions` : ajoute des colonnes et des contraintes aux abonnements et aux paiements. Aucune donnée supprimée.
- Le planificateur lance `subscriptions:advance` toutes les heures.

---

## [0.17.0] - 2026-12-27 (phase 11 : rapports et exports)

### Ajouté
- Page « Rapports » : quinze rapports, du résultat par mois au relevé de compte d'un client. Chaque total s'ouvre sur ses opérations, puis sur la fiche de chacune.
- Export de chaque rapport en Excel ou en PDF, en français, arabe et anglais.
- « Tout exporter » : un classeur Excel avec toutes les données que la personne peut lire.
- Tableau de bord : évolution sur 12 mois, meilleures ventes, voyages en cours. Les totaux s'ouvrent sur leur rapport.
- Fiche d'un client : bouton « Relevé de compte ».
- Droits « Consulter les rapports », « Exporter en Excel et PDF » et « Voir la trésorerie » dans l'écran des rôles.

### Modifié
- Un montant s'arrondit au pair partout : l'écran, un PDF et l'API donnent le même centime. Un montant qui n'est pas rond affiche ses deux décimales (« 13 437,50 DA »).

### Corrigé
- PDF en arabe : une parenthèse à la fin d'un nom latin reste à sa place, y compris sur les factures.
- Un PDF refusé par le serveur affiche la vraie raison.

### Sécurité
- Chaque export est inscrit au journal de l'espace.
- Un rapport ne montre les coûts et les bénéfices qu'à qui a déjà le droit de les voir.

### Dépendances
- `openspout/openspout` pour écrire les fichiers Excel. Après la mise à jour : `composer install` dans `backend`.

### Migration
- Aucune.

---

## [0.16.0] - 2026-12-27 (phase 10 : assistant de saisie)

### Ajouté
- Page « Assistant » : une phrase écrite ou dictée, en français, arabe ou anglais, ouvre un achat, une dépense ou une vente déjà remplis. Rien n'est enregistré sans la personne.
- Lecture d'une facture ou d'un reçu en photo ou en PDF. Le fichier se joint ensuite à la fiche.
- Questions sur ses chiffres : solde d'un client, stock, prix, voyage, bénéfice, dépenses.
- Alertes avant d'enregistrer : facture déjà saisie, fichier déjà joint, total qui ne correspond pas aux lignes.
- Création sur place d'un fournisseur ou d'un produit inconnu.
- Quota mensuel selon l'offre et consommation par personne.
- Administration : état de l'assistant, interrupteur général, consommation par espace.
- Commande `ai:check`, qui vérifie la clé du service sans l'afficher.
- Dépenses : filtre par dates.

### Modifié
- La page d'accueil ne présente plus que des fonctions disponibles.
- La taille des pièces jointes s'affiche dans la langue de la personne.

### Sécurité
- Seule la phrase ou la photo part vers le service d'IA. Clients, fournisseurs, produits et montants enregistrés restent sur le serveur.
- Le micro est autorisé pour l'application seule.

### Dépendances
- `pdfjs-dist` pour lire les PDF dans le navigateur. Après la mise à jour : `npm install` dans `frontend`.

### Migration
- 1 migration : une colonne pour reconnaître un fichier déjà joint. Aucune donnée existante modifiée.

### À faire de votre côté
- Remplacer la clé d'exemple par une vraie clé NVIDIA dans `backend/.env`. D'ici là, la page indique que l'assistant n'est pas disponible.

---

## [0.15.0] - 2026-12-27 (phase 9 : prix de vente et rentabilité)

### Ajouté
- Page « Rentabilité » : résultat mois par mois, comparaison des voyages, bénéfice par produit, prix de vente.
- Prix conseillés à partir du coût réel, pour chaque marge et chaque unité, avec essai d'un autre coût.
- Prix décidés par produit ou variante, avec leur historique. La vente propose le prix décidé.
- Liste des prix à revoir : vendus à perte, sous la marge visée, sans prix.
- Fiche d'un voyage : part du coût récupérée, résultat à ce jour, résultat prévu.
- Fiche d'un produit : ses prix et la marge qu'ils laissent.
- Droits « Fixer les prix de vente » et « Voir la rentabilité » dans l'écran des rôles.
- Prix de vente dans l'espace de démonstration.

### Corrigé
- Une dépense de transport enregistrée très vite n'est plus refusée quand un produit n'a pas de poids : la répartition se fait à la valeur, comme l'écran le propose.

### Sécurité
- Prix conseillés et rentabilité demandent aussi le droit de voir les coûts de revient. Un vendeur reçoit le prix décidé, jamais le coût.

### Migration
- 1 migration : une nouvelle table pour les prix décidés et une colonne de réglages. Aucune donnée existante modifiée.

---

## [0.14.0] - 2026-12-27 (phase 8 : factures et créances)

### Ajouté
- Factures en PDF depuis une vente, en français, arabe ou anglais, avec le logo et les mentions de l'entreprise.
- Avoir pour un retour, devis d'une vente en brouillon, bon de livraison.
- Page « Factures » : recherche, filtres, total facturé, ouverture du PDF.
- Envoi d'une facture par e-mail, en pièce jointe.
- Paramètres, onglet « Factures » : identité, logo, début et premier numéro, langue, nom de la taxe, bas de page.
- Clients, onglet « Créances » : ce que doit chaque client, selon son retard.
- Droit « Faire, envoyer et annuler des factures » dans l'écran des rôles.
- Factures et avoir dans l'espace de démonstration.

### Modifié
- Une vente facturée ne se rouvre pas et ne s'annule pas avant l'annulation de sa facture.

### Sécurité
- Une facture émise est figée par la base de données : ni son contenu, ni son numéro ne changent.
- Les PDF et le logo passent par l'API, avec la session. Aucune adresse publique ne les donne.
- L'image du logo est redessinée avant d'être enregistrée.

### Dépendances
- `dompdf/dompdf` pour les PDF, `tecnickcom/tc-lib-unicode` pour l'écriture arabe. Après la mise à jour : `composer install` dans le conteneur PHP.

### Migration
- 1 migration, qui complète la table des factures encore vide. Aucune donnée existante modifiée.

---

## [0.13.0] - 2026-12-27 (phase 7 : clients et ventes)

### Ajouté
- Page « Ventes » : par pièce, paquet ou carton, en brouillon ou confirmées, avec remises, livraison et taxe.
- Pendant la saisie : stock disponible, dernier prix demandé au client, et marge pour les rôles qui voient les coûts.
- Page « Clients » : solde, plafond de crédit, historique. Un client se crée aussi depuis une vente.
- Paiements partiels, échéance, remboursement.
- Retours, avec ou sans remise en stock.
- Bénéfice, marge et taux de marque de chaque vente, au coût exact des pièces sorties.
- Tableau de bord : argent dû par les clients et marge du mois.
- Dernières ventes sur la fiche d'un produit ; ventes dans l'espace de démonstration.
- Droits des ventes et des clients dans l'écran des rôles.

### Modifié
- Choisir un produit dans un achat ou une vente ne demande plus le droit de gérer le catalogue.
- La carte « Marge » du tableau de bord n'apparaît que pour les rôles qui voient les coûts.

### Corrigé
- Retirer une ligne d'un achat dont une réception avait été annulée échouait.

### Sécurité
- Le coût, le bénéfice et la marge ne sont pas envoyés aux rôles qui n'y ont pas droit.

### Migration
- 2 migrations, qui complètent les tables de ventes encore vides. Aucune donnée existante modifiée.

---

## [0.12.0] - 2026-12-27 (phase 6 : stock)

### Ajouté
- Page « Stock » : quantités en pièces et en cartons, mouvements, transferts, dépôts, valeur au coût de revient.
- Réception d'un achat en une ou plusieurs fois, avec les pièces qui n'arriveront pas.
- Corrections de stock (comptage, casse, perte, stock de départ) et transferts entre dépôts, immédiats ou en route.
- Sur la fiche d'un produit : suivi du stock, seuil d'alerte, « premier arrivé, premier vendu » ou coût moyen.
- Au tableau de bord : valeur du stock et produits à racheter.
- Droits du stock dans l'écran des rôles, et stock dans l'espace de démonstration.
- Commande `stock:receive-past`, pour les achats reçus avant ce module.

### Modifié
- « Réceptionner » demande ce qui est arrivé et fait entrer la marchandise en stock.
- « Rouvrir » un achat reçu demande une confirmation, car sa marchandise ressort du stock.
- Une dépense tardive ne change plus que le coût des pièces encore en stock.

### Sécurité
- Le stock ne peut pas devenir négatif, même si deux sorties partent au même instant.
- La base refuse de modifier ou d'effacer un mouvement.
- Les coûts ne sont pas envoyés aux rôles qui n'y ont pas droit. Changer la méthode de coût d'un produit demande aussi ce droit.

### Migration
- 1 migration, qui complète les tables de stock encore vides. Lancer ensuite `php artisan stock:receive-past`.
- Elle refuse de revenir en arrière dès que le stock contient des données : restaurer plutôt une sauvegarde.

---

## [0.11.0] - 2026-12-27 (phase 5 ter : administration de la plateforme)

### Ajouté
- Espace d'administration pour le rôle `SuperAdmin`, séparé de celui des commerçants : vue d'ensemble, comptes, espaces, abonnements, offres, annonces, journal, état du système, réglages.
- Double authentification par application, avec QR code et codes de secours. Obligatoire pour un `SuperAdmin`, proposée à tous dans « Mon profil ».
- « Accès du support » : le commerçant accepte, refuse ou arrête la lecture de ses données.
- Annonces en haut des pages, en français, en arabe et en anglais.
- Commandes `platform:admin` (donner ou retirer le rôle) et `demo:code`.
- Compte SuperAdmin Demo et huit entreprises fictives.

### Corrigé
- Après une déconnexion, la personne suivante arrivait sur la page ouverte par la précédente.
- Une fenêtre demandant un motif n'affichait pas l'erreur renvoyée par le serveur.

### Sécurité
- Annoncer une fausse adresse IP permettait de contourner la limite de 5 connexions par minute. Seuls les serveurs déclarés dans `TRUSTED_PROXIES` sont désormais crus.
- Un journal de la plateforme que la base refuse de modifier ou d'effacer : connexions, refus, actions d'administration, pannes.
- Suspendre un compte ferme aussitôt ses sessions.

### Migration
- 1 migration : journal de la plateforme, annonces, accès du support, colonnes de double authentification. Aucune donnée existante modifiée.
- Nouvelle variable `TRUSTED_PROXIES`, à remplir seulement si un répartiteur de charge ou un CDN est placé devant l'application.

---

## [0.10.0] - 2026-12-27 (phase 5 bis : équipe et paramètres)

### Ajouté
- Page « Équipe » : membres, invitations par e-mail, changement de rôle, suspension, retrait, places de l'offre.
- Page d'invitation : la personne crée son compte ou se connecte, et arrive directement dans l'espace qui l'invite.
- Rôles propres à l'entreprise, à créer de zéro ou à partir d'un rôle existant.
- Journal de l'espace, à filtrer par membre.
- Page « Paramètres » : nom, description, langue des invitations, fuseau horaire.
- E-mail d'invitation en français, en arabe et en anglais.
- Un rôle « Acheteur » dans l'espace de démonstration.

### Corrigé
- Accepter une invitation échouait toujours.
- La liste des espaces affichait le nom technique du rôle (« owner »).

### Sécurité
- Impossible de donner, à soi ou à un autre, un rôle ou un droit que l'on n'a pas.
- Le nombre de personnes prévu par l'offre est contrôlé, même si deux invitations partent au même instant.
- Le lien d'invitation n'est transmis qu'à la personne invitée : l'API ne le renvoie jamais et le journal ne le contient pas.
- Envoi d'invitations limité à 5 par minute et par adresse IP.

### Migration
- 1 migration : une seule invitation en attente par adresse et par espace, garantie par la base.

---

## [0.9.0] - 2026-12-27 (phase 5 : coût de revient)

### Ajouté
- Coût de revient par pièce, en dinars et dans la devise de l'achat, sur la fiche d'un achat et d'un voyage, avec le détail par catégorie de dépense.
- État du coût : réel, estimé, ou incomplet avec le montant qui manque.
- Versions : chaque dépense ou correction en ajoute une, les anciennes ne changent jamais.
- Coût total du voyage, y compris les dépenses qu'aucun produit ne porte.
- Coût de revient rappelé dans l'historique des prix d'un produit.
- Commande `php artisan costs:refresh`, qui calcule les coûts des achats antérieurs et vérifie les autres.

### Modifié
- Quand la limite de 60 requêtes par minute est atteinte, les listes et les fiches l'indiquent et reprennent d'elles-mêmes, sans erreur à l'écran.

### Sécurité
- Le coût de revient est réservé aux rôles propriétaire, administrateur, gérant et comptable. L'API ne le transmet pas à un employé.

### Migration
- 1 migration sur `landed_costs`, table jusqu'ici vide : colonnes figées par type de frais remplacées par le détail par dépense, numéro de version, une seule version en vigueur garantie par la base. Lancer ensuite `php artisan costs:refresh`.

---

## [0.8.0] - 2026-12-27 (phase 4 : dépenses)

### Ajouté
- Dépenses rattachées à un voyage, à un achat ou à aucun des deux (frais général), dans toute devise, estimées ou réelles, avec reçu joint.
- Répartition entre les produits selon la valeur, la quantité, le poids, le volume ou à la main, avec aperçu pendant la saisie. Elle suit les achats : ajouter, corriger ou annuler un achat repartage les dépenses.
- Poids ou volume manquant : refus qui nomme les produits. Une dépense impossible à répartir est signalée et se débloque dès que la fiche est complétée.
- Approbation : la saisie d'une personne sans droit d'approuver attend et ne compte pas. Refus et annulation demandent un motif.
- Budget du voyage par catégorie : dépensé et prévu.
- Huit dépenses dans l'espace de démonstration.

### Corrigé
- Deux achats enregistrés au même instant sur un même voyage pouvaient échouer (interblocage en base). Les verrous sont désormais pris dans un ordre fixe.

### Migration
- 1 migration additive : taux, achat concerné, estimation et annulation des dépenses, parts par ligne d'achat, contrôles de cohérence en base.

---

## [0.7.0] - 2026-12-27 (phase 3 : achats)

### Ajouté
- Achats rattachés à un fournisseur et à un voyage : lignes par conditionnement ou à la pièce, prix par unité, par pièce ou pour toute la ligne, remises, frais de la facture.
- Taux de change figé à l'enregistrement. Un taux saisi ensuite ne change aucun achat passé.
- Paiements partiels, dans la devise de l'achat ou une autre, avec l'écart de change. Un paiement s'annule avec un motif.
- Brouillon, commande, réception, annulation. Seul un brouillon se supprime.
- Budget engagé et achats sur la fiche du voyage, achats sur celle du fournisseur, prix obtenus sur celle du produit.
- Moyens de paiement propres à l'entreprise, en plus des quatre fournis.
- Trois achats dans l'espace de démonstration.

### Modifié
- Les totaux du tableau de bord sont des montants décimaux exacts, transmis en texte.

### Migration
- 1 migration additive : taux et annulation des achats, prix par pièce, paiements dans une autre devise, contrôles de cohérence en base.

---

## [0.6.0] - 2026-12-27 (phase 2 : voyages et change)

### Ajouté
- Voyages avec budget, réserves par catégorie et statut.
- Carnet de change : taux obtenu, surcoût par rapport au taux officiel, moyenne par devise, annulation avec motif.
- Taux propre à un voyage, proposé avant le taux général.
- Pièces jointes privées sur un voyage (JPG, PNG, WebP, PDF).
- Message clair quand la limite de 60 requêtes par minute est atteinte.
- 35 tests backend et 2 parcours dans un navigateur.
- Commande `demo:setup` : cinq comptes de démonstration, un par rôle, et un espace fictif ([mode d'emploi](LOCAL_SETUP.md#54-demo-accounts)). Refusée en production.

### Migration
- 3 migrations additives : voyages, `currency_exchanges`, rattachement des documents.

---

## [0.5.0] - 2026-12-27 (correction de la phase 1)

### Corrigé
- Un onglet resté ouvert gardait l'ancienne version de l'application et affichait « Bientôt disponible » à la place des nouveaux écrans. La nouvelle version s'installe maintenant au changement de page, sans interrompre une saisie. Nginx fait revalider `index.html` et `sw.js` à chaque visite.
- Après un enregistrement, la page suivante s'ouvre en haut.
- Une fiche supprimée n'est plus redemandée, ni affichée depuis le cache.

### Ajouté
- Fiches de lecture des fournisseurs et des produits, avec Modifier, Archiver ou Réactiver, et Supprimer.
- Fournisseur habituel d'un produit : choix, filtre, liste des produits sur la fiche du fournisseur.
- Filtre des fournisseurs par pays, taux en vigueur à une date passée, historique des taux par période.
- Numéro de version en bas du menu.

### Modifié
- Le rôle `staff` crée, modifie et archive fournisseurs et produits. Il ne les supprime pas.
- Après une écriture, seules les données concernées sont rechargées.

### Migration
- 2 migrations additives : `products.supplier_id` et permissions du rôle `staff`.

---

## [0.4.0] - 2026-12-27 (phase 1 : référentiels)

### Ajouté
- Fournisseurs avec contacts, produits avec conditionnements et variantes, catégories, unités et devises propres à chaque espace.
- Taux de change historisés (payé, officiel, personnalisé), convertisseur, écart entre taux payé et taux officiel.
- Calcul du prix d'achat à l'unité, en devise et en dinars, en décimal exact.
- Limite de produits de l'offre contrôlée par l'API ; journal des modifications.
- 80 tests backend, 31 tests frontend et 2 parcours dans un navigateur.

### Modifié
- Un code ou un code-barres est unique dans un espace, et non plus dans toute l'application.
- Carton, boîte et paquet n'ont plus de contenu fixe : il se définit sur chaque produit.
- `GET /workspaces` renvoie les permissions de la personne ; les menus en dépendent.
- Le bouton d'inspection des requêtes ne s'affiche qu'avec `VITE_QUERY_DEVTOOLS=true`.

### Sécurité
- Les modèles métier refusent toute lecture sans espace courant et toute écriture dans un autre espace. Des clés étrangères le garantissent aussi dans PostgreSQL.

### Migration
- 4 migrations additives. Sauvegarder la base avant `php artisan migrate`, puis lancer `php artisan db:seed --class=CurrencySeeder` et `--class=UnitSeeder`.

---

## [0.3.1] - 2026-12-27

### Corrigé
- Envoi des e-mails par le vrai fournisseur SMTP : `docker-compose.yml` n'impose plus Mailpit, les réglages `MAIL_*` se trouvent uniquement dans `backend/.env`.
- `MAIL_ENCRYPTION` (`ssl` ou `tls`) est de nouveau pris en compte.
- Un e-mail en échec est retenté après 30 s, 2 min et 10 min, puis conservé dans `failed_jobs`.
- Les mots de passe n'apparaissent plus dans les traces d'erreur PHP.
- Nginx retrouve PHP-FPM après la recréation de son conteneur (erreur 502).

### Ajouté
- Guide d'accès à PostgreSQL depuis Windows : `docs/ACCES_BASE_DE_DONNEES.md`.

---

## [0.3.0] - 2026-12-27

### Ajouté
- Page d'accueil publique, inscription, connexion, confirmation d'adresse, mot de passe oublié, tableau de bord et profil, reliés à l'API. Interface en français, arabe (droite à gauche) et anglais.
- Routes `GET /plans` et `GET /workspaces/{id}/dashboard`.
- Mailpit pour lire les e-mails en local, environnement de test isolé (`docker-compose.test.yml`).
- 55 tests frontend et 5 parcours dans un vrai navigateur.

### Corrigé
- Import de `@tanstack/react-query-devtools` et erreurs de compilation du frontend.
- E-mail de confirmation jamais envoyé, qui bloquait tout nouveau compte.
- Accès aux données d'un autre espace de travail par l'en-tête `X-Workspace-ID`.
- Déconnexion : le jeton est révoqué par le serveur.
- Planificateur qui redémarrait en boucle ; lenteur de l'API en développement.
- Vite ne voyait pas les fichiers modifiés sous Docker Desktop.

---

## [0.2.0] - 2026-12-08 (Phase 2 Complete)

### Added - Docker Infrastructure
- **docker-compose.yml** - Complete development environment with 7 services:
  - PostgreSQL 16 with extensions (uuid-ossp, pgcrypto, pg_trgm, btree_gin, btree_gist, pg_stat_statements)
  - Redis 7 with persistence and password auth
  - PHP-FPM 8.3 with all required extensions (pdo_pgsql, redis, bcmath, pcntl, gd, intl, zip, imagick, sockets)
  - Nginx with rate limiting, SSL termination, security headers
  - Vite dev server with HMR on port 5173
  - Queue worker (2 replicas) and Scheduler
- **docker-compose.prod.yml** - Production environment with:
  - Multi-replica services (php-fpm x2, queue x2)
  - SSL/TLS with Let's Encrypt (certbot)
  - Resource limits and health checks
  - Rolling update strategy
- **docker-compose.staging.yml** - Staging environment template
- **Dockerfiles** for all services (dev + prod variants)
- **Nginx configurations** for dev and production with rate limiting, CSP, security headers
- **PostgreSQL initialization** with required extensions
- **Environment templates** (.env.example, .env.production.example, .env.staging.example)

### Added - Laravel 13 Backend
- **Modular architecture** with `app/Modules/` structure
- **Core files**: artisan, bootstrap/app.php, composer.json (100+ packages)
- **HTTP Kernel** with middleware groups (web, api, sanctum)
- **Console Kernel** with scheduled jobs (subscriptions, profitability, AI, maintenance)
- **Exception Handler** with API error formatting
- **Traits**: `BelongsToWorkspace` (global scopes), `HasUuid`, `Auditable`
- **Middleware**: `ResolveTenant`, `ValidateWorkspaceAccess`, `ApiRateLimiter`, `CheckSubscription`, `CheckFeatureAccess`, `CheckRole`, `CheckPermission`
- **Service Providers**: App, Auth, Event, Route, Telescope
- **Route structure**: 100+ API endpoints organized by module
- **Configuration**: 13 config files (app, database, sanctum, cors, session, cache, queue, filesystems, broadcasting, mail, logging, view)
- **Directory structure**: Modular with Services, Contracts, DTOs, Concerns, Policies, Rules

### Added - React 18 + TypeScript + Vite Frontend
- **Package.json** with 60+ dependencies (React, TanStack Query, Zustand, React Hook Form, Zod, shadcn/ui, Tailwind, PWA)
- **Build config**: Vite 5 with PWA plugin, TypeScript strict mode, path aliases
- **Styling**: Tailwind CSS 3.4 with custom Caba Business theme (navy, teal, profit/loss colors)
- **State management**: TanStack Query (server), Zustand (client)
- **Forms**: React Hook Form + Zod validation
- **UI Components**: Button, LoadingScreen, ErrorBoundary, Header, Sidebar, MobileNav, PWAUpdateBanner, OfflineBanner, InstallPrompt, NotFound, AccessDenied
- **Layout**: Responsive Layout with desktop sidebar + mobile bottom nav
- **Services**: API client with interceptors, QueryClient with queryKeys factory
- **Contexts**: AuthContext, WorkspaceContext, ThemeProvider, RTLProvider, PWAProvider
- **Stores**: authStore, workspaceStore (Zustand with persistence)
- **Hooks**: useTheme, useRTL
- **Utils**: Comprehensive formatters (dates, currency, numbers, files)
- **Types**: Complete TypeScript definitions for all entities (User, Workspace, Trip, Supplier, Product, Purchase, Expense, Inventory, Customer, Sale, Subscription, AI, Reports)
- **PWA**: Manifest, Service Worker (Workbox), offline support, install prompt, update notification

### Added - Developer Experience
- **PowerShell scripts**: `scripts/dev.ps1` (up, down, logs, shell, db-shell, test, lint, format), `scripts/deploy.ps1` (deploy, rollback, backup, status)
- **CI/CD Pipeline**: GitHub Actions with 8 jobs (backend-lint, backend-test, frontend-lint, frontend-test, e2e-test, docker-build, security-scan, deploy)
- **Code Quality**: PHP Pint, PHPStan, Rector, ESLint, Prettier, TypeScript strict
- **Testing**: Pest (backend), Vitest (frontend), Playwright (E2E)
- **Documentation**: LOCAL_SETUP.md with complete setup guide

### Added - Documentation (Phase 1 Complete)
- ENVIRONMENT_REPORT.md
- FUNCTIONAL_REQUIREMENTS.md (15 modules, 100+ requirements)
- SYSTEM_ARCHITECTURE.md (architecture diagrams, patterns, tech stack)
- DATABASE_SCHEMA.md (ER diagram, 50+ tables, migrations)
- API_STRUCTURE.md (17 endpoint groups, payloads, rate limits)
- FINANCIAL_BUSINESS_RULES.md (authoritative calculations, 50+ test scenarios)
- AI_INTEGRATION.md (Nemotron provider, extraction schemas, voice pipeline)
- SAAS_SUBSCRIPTION_ARCHITECTURE.md (4-tier plans, usage tracking, manual payments)
- SECURITY_STRATEGY.md (4-layer auth, encryption, audit, compliance)
- DEVELOPMENT_ROADMAP.md (16-week plan, milestones, risks)
- PROJECT_STATUS.md, ROADMAP.md, TECHNICAL_DECISIONS.md, CHANGELOG.md

### Technical Decisions Recorded (TD-001 to TD-020)
- Modular monolith architecture
- PostgreSQL with UUIDs
- Shared database with logical tenant isolation
- Laravel Sanctum for SPA auth
- 4-layer authorization
- React + TypeScript + Vite
- shadcn/ui + Tailwind CSS
- TanStack Query + Zustand
- React Hook Form + Zod
- Vite PWA with Workbox
- NVIDIA Nemotron 3 Ultra for AI
- Backend-only financial calculations
- FIFO default, WAC optional inventory
- Manual payments first, provider interface ready
- Historical exchange rate preservation
- 6-method expense allocation with deterministic rounding
- 10-stage voice pipeline with confirmation
- IndexedDB + Background Sync for offline
- Algeria locale (DZD, Africa/Algiers, French/Arabic)
- Comprehensive immutable audit logging

---

## [0.1.0] - 2026-12-08 (Phase 1 Complete)

### Added
- Complete Phase 1 documentation suite (10 documents)
- Environment inspection and validation
- Technical decision log established
- Project status tracking initialized

### Decisions
- TD-001 through TD-020 recorded (see TECHNICAL_DECISIONS.md)

---

## Release Notes Template

```markdown
## [X.Y.Z] - YYYY-MM-DD

### Added
- New features

### Changed
- Changes to existing functionality

### Deprecated
- Soon-to-be removed features

### Removed
- Removed features

### Fixed
- Bug fixes

### Security
- Security improvements
```

---

**Maintainer:** Principal Architect  
**Update Frequency:** Per phase completion