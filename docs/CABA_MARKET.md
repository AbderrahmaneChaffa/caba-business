# Caba Market : conception

Ce document décrit comment la place de marché s'ajoute à Caba Business : les données, les règles et la sécurité. Il s'adresse à la personne qui développe ou vérifie le module. L'avancement réel de chaque étape est dans la [feuille de route](../ROADMAP.md).

## En bref

Caba Market n'est pas une deuxième application. C'est une vitrine publique posée sur les mêmes produits, le même stock et les mêmes ventes que Caba Business.

| Espace | Adresse | Qui |
|---|---|---|
| Vitrine publique | `/market` | tout visiteur, sans compte |
| Boutique en ligne | `/store` dans l'espace du commerçant | membres de l'espace, selon leur rôle |
| Administration | `/admin/market` | `SuperAdmin` |

## Ce qui est réutilisé

| Besoin | Existant | Ce qui change |
|---|---|---|
| Produit, variantes, unités | `products`, `product_variants`, `units` | rien : une **annonce** cite le produit, elle ne le recopie pas |
| Photos | `product_images`, créée au départ et jamais utilisée | reçoit l'espace propriétaire et les dimensions |
| Stock | `StockLedger`, seul à écrire dans les lots | tient compte de ce que les commandes ont réservé |
| Vente, marge, paiement, retour, facture | `SaleService`, `SaleReturnService`, `InvoiceService` | une vente connaît son origine |
| Client du commerçant | `customers` | créé ou retrouvé par son téléphone quand une commande est acceptée |
| Compte de l'acheteur | `users` | `users.account` dit s'il vient de Caba Market ; il n'a alors pas d'espace de travail |
| Saisie envoyée deux fois | en-tête `Idempotency-Key` | même principe, y compris sans compte |
| Journal | `audit_logs`, `platform_logs` | nouveaux événements |

## Données ajoutées

| Table | Contenu | Portée |
|---|---|---|
| `stores` | la boutique : nom, adresse web, logo, bannière, contact, état, retrait | une par espace |
| `store_delivery_rates` | wilayas livrées, tarif, délai | espace |
| `market_categories` | catégories publiques, en trois langues | plateforme |
| `listings` | l'annonce d'un produit : titre, texte, prix public, promotion, état | espace |
| `listing_variants` | variantes proposées et leur prix | espace |
| `market_checkouts` | un envoi de commande, pour ne jamais l'enregistrer deux fois | plateforme |
| `market_orders`, `market_order_items` | la commande d'une boutique, prix et noms figés | espace |
| `market_order_events` | chaque changement d'état : qui, quand, pourquoi | espace |
| `customer_addresses` | adresses enregistrées d'un acheteur | compte |
| `market_cases`, `market_case_messages` | signalements, réclamations et leurs messages | une réclamation : l'espace et la plateforme ; un signalement : la plateforme seule |

Sur `sales` : `source` (vente directe ou Caba Market). La commande cite sa vente, et une vente n'appartient qu'à une commande.

## Boutique

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending: demande d'ouverture
    pending --> active: acceptée
    pending --> draft: à corriger
    active --> closed: fermée par le commerçant
    closed --> active: rouverte
    active --> suspended: suspendue par l'administration
    suspended --> active: rétablie
```

- Une boutique par espace. Son adresse web est unique et ne change plus après l'ouverture, pour ne pas casser les liens partagés.
- Une boutique est visible si elle est `active`, si l'accès de l'espace est complet (ni essai fini, ni abonnement impayé, ni suspension) et si son offre y donne droit.
- Une boutique suspendue ne peut pas être rouverte par son propriétaire.

## Annonce

- Un produit a au plus une annonce. Le commerçant choisit l'unité vendue en ligne : pièce, paquet, carton.
- **Le prix public est saisi dans l'annonce.** L'écran montre le coût de revient aux seuls rôles qui ont le droit de le voir. L'API publique ne le connaît pas.
- Prix promotionnel : toujours inférieur au prix public, avec une date de début et de fin facultatives.
- Quantité en ligne : facultative. Elle limite ce que Caba Market peut vendre, même si le stock est plus grand.
- Disponible en ligne = le plus petit entre la quantité en ligne et (stock du dépôt de la boutique − réservations), en unités de vente entières.
- États : brouillon, en attente d'accord, publiée, en pause, refusée, retirée par l'administration. Une annonce retirée ne peut pas être republiée par le commerçant.
- Une annonce disparaît d'elle-même si son produit est archivé ou supprimé.

### Photos

Formats acceptés : JPEG, PNG, WebP, 10 Mo au plus. Le serveur vérifie le contenu, pas l'extension, puis **redessine l'image** en WebP dans deux tailles. Rien du fichier d'origine n'est conservé : ni position GPS, ni données cachées. Les noms sont tirés au hasard. Une photo compte dans l'espace de stockage de l'offre.

## Commande

Un panier peut contenir les articles de plusieurs boutiques. Il produit une commande par boutique, avec son propre numéro et sa propre livraison. Tout est enregistré, ou rien.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> confirmed: acceptée
    pending --> refused: refusée
    pending --> cancelled: annulée ou expirée
    confirmed --> preparing
    confirmed --> cancelled
    preparing --> ready
    preparing --> cancelled
    ready --> shipped: livraison
    ready --> delivered: retrait
    ready --> cancelled
    shipped --> delivered
    shipped --> cancelled: non remise
    delivered --> refunded: tout rendu et remboursé
```

- Un petit commerçant ne suit pas chaque étape : entre « acceptée » et « remise », il peut en sauter. « Expédiée » n'existe que pour une livraison.
- « Remboursée » n'est jamais choisi à la main. L'état se déduit de la vente : tous les articles rendus, l'argent rendu et plus rien à payer. Annuler ce retour remet la commande en « livrée ». Les frais de livraison restent dus, sauf geste du commerçant dans la vente.

### Stock et vente : quand

| Moment | Stock | Vente |
|---|---|---|
| Commande passée | **réservé** : plus personne ne peut le vendre, ni en ligne ni en boutique | aucune |
| Refus, annulation ou expiration avant accord | réservation levée | aucune |
| Commande acceptée | **sorti** des lots, coût figé | créée et confirmée par `SaleService` |
| Annulation après accord | rendu aux lots, au même coût | annulée avec le motif |
| Retour après livraison | rendu par un retour de vente | retour et remboursement existants |

- **Une commande en attente est la réservation.** Il n'y a pas de deuxième compteur qui pourrait se dérégler : réservé = somme des articles des commandes en attente.
- Une vente directe ou un transfert ne peut pas prendre des pièces réservées. Une correction de stock le peut, car elle constate un fait ; la commande devra alors être refusée.
- Une commande sans réponse expire. Le délai est un réglage de l'administration.
- Une vente née d'une commande se gère depuis la commande : elle ne se modifie, ne se rouvre et ne s'annule pas depuis le module Ventes. Paiements, retours et factures s'y font normalement.
- L'état du paiement affiché à l'acheteur est celui de la vente. Il n'est jamais saisi deux fois.

### Verrous

Ordre : vente si elle existe, commande, espace (codes), produits triés par identifiant, annonces. Une commande en attente n'a pas de vente : elle se verrouille donc seule. Si elle est acceptée pendant qu'une autre demande attend, cette demande est refusée et la fiche se relit. Un panier de plusieurs boutiques les prend toujours dans le même ordre. Le contrôle du stock se fait toujours après avoir verrouillé les produits.

Essai du 28 décembre 2026 : 18 acheteurs et 5 ventes en magasin ont demandé au même instant un stock qui suffisait à 8 d'entre eux. Huit ont été servis, les autres refusés, et le stock a fini à zéro, jamais en dessous.

### Contrôle des prix

Le navigateur envoie des articles et des quantités, jamais un prix à appliquer. Le serveur recalcule tout sous verrou. Il reçoit aussi le total que la personne a vu : s'il a changé entre-temps, rien n'est enregistré et le nouveau total lui est montré.

Le stock exact d'une boutique n'est jamais donné. Seule exception : quand la quantité demandée le dépasse, le panier dit combien il en reste, car l'acheteur doit pouvoir corriger.

## Sécurité

### Ce que voit un visiteur

Les adresses publiques travaillent dans une troisième portée de PostgreSQL, `market`, à côté de « un espace » et « toute la plateforme ». Dans cette portée, la base ne donne que les boutiques ouvertes, leurs annonces publiées, leurs photos et leurs tarifs de livraison. **Coûts, achats, voyages, dépenses, marges, fournisseurs, ventes et commandes n'y existent pas**, même si le code les demandait par erreur.

Seules les colonnes listées dans les réponses publiques sortent. Un test compare ces réponses à une liste fermée.

### Ce que voit un acheteur

- Avec un compte : ses commandes, retrouvées par son compte et jamais par un identifiant fourni. La base travaille alors dans une quatrième portée, `buyer:<compte>` : elle ne montre que les commandes de cette personne, en lecture seule, et ses adresses.
- `users.account` (`merchant` ou `customer`) **ne donne aucun droit**. Il dit seulement où la personne arrive après la connexion et quel nom portent ses e-mails. Il devient `merchant` quand elle crée ou rejoint un espace.
- Une commande passée sans compte rejoint un compte seulement avec sa clé secrète. Une commande déjà rattachée à quelqu'un d'autre est refusée.
- L'adresse e-mail doit être confirmée pour lire l'historique et les adresses.
- Sans compte : le lien de suivi porte une clé secrète calculée par le serveur. Sans ce lien, il faut le numéro de commande **et** le téléphone, avec un nombre d'essais limité.
- La clé est placée après le « # » du lien : le navigateur ne l'envoie pas avec la page, et l'application la transmet dans un en-tête. Elle n'entre donc dans aucun journal d'adresses.
- Rien d'une commande n'est gardé sur l'appareil, qui peut être partagé. Seul le panier y reste.
- Un numéro de commande est tiré au hasard : il ne dit ni combien de commandes existent, ni laquelle suit.

### Abus

| Risque | Réponse |
|---|---|
| Prix ou total modifié | recalcul côté serveur |
| Double envoi | une clé par envoi, enregistrée dans la même transaction |
| Fausses commandes en série | nombre limité par adresse IP, et de commandes en attente par téléphone et par boutique |
| Lecture de la commande d'un autre | clé secrète, compte, ou numéro et téléphone |
| Boutique ou annonce d'un autre espace | filtre de l'application, puis règles de PostgreSQL |
| Fichier piégé | image redessinée, servie avec un type fixe |

### Administration

Le `SuperAdmin` voit les boutiques, les annonces et les chiffres globaux. Il voit d'une commande son numéro, sa boutique, son état, ses montants et sa wilaya : ni nom, ni téléphone, ni adresse. Les coordonnées n'apparaissent que dans une réclamation envoyée par l'acheteur lui-même.

| Action | Motif | Ce qui se passe |
|---|---|---|
| Accepter une boutique ou une annonce | non | elle devient visible ; le commerçant est prévenu |
| Renvoyer une boutique, refuser une annonce | oui | le commerçant corrige et redemande |
| Suspendre une boutique | oui | elle disparaît aussitôt ; les commandes déjà passées se terminent |
| Retirer une annonce | oui | elle disparaît, ses photos changent d'adresse, le commerçant ne peut plus la republier |
| Rétablir | oui | la boutique redevient visible ; l'annonce attend que son commerçant la remette en ligne |
| Clore une réclamation ou un signalement | oui | la commande, la vente et le stock ne changent pas |

Chacune s'inscrit dans le journal de la plateforme. Une boutique jamais envoyée et une annonce en brouillon ne se montrent pas à l'administration : elles restent l'affaire du commerçant.

### Signalements et réclamations

- **Signalement** : n'importe quel visiteur signale une annonce ou une boutique. La boutique n'en sait rien. PostgreSQL lui cache ces lignes, pas seulement l'application.
- **Réclamation** : l'acheteur d'une commande acceptée explique son problème. Lui, la boutique et l'administration écrivent dans le même échange. Chacun lit « la boutique » ou « Caba Market », jamais le nom d'un employé.
- L'administration arbitre, elle ne rembourse pas : l'argent et le stock passent toujours par la vente du commerçant.

## Paiement, livraison, commission

- **Paiement.** Disponibles : en espèces à la livraison, ou au retrait.
- **Livraison.** Par le commerçant, avec un tarif par wilaya, ou retrait. Le commerçant peut noter le nom du transporteur et le numéro du colis. Aucun transporteur n'est branché.
- **Commission.** Aucune. Chaque commande porte des frais de plateforme, calculés dans la seule classe `PlatformFee`, qui rend zéro.
- Les wilayas sont les 69 en vigueur depuis la loi n° 26-06 du 4 avril 2026 et le décret n° 26-206 du 25 mai 2026 ([liste](https://algerie-eco.com/2026/06/05/algerie-les-noms-et-les-numeros-des-nouvelles-wilayas-fixes/)).

### États du paiement

L'état se lit dans la vente. Personne ne le saisit une seconde fois.

| État | Quand |
|---|---|
| En attente | rien n'est encore reçu |
| Payée en partie | un acompte, ou un livreur qui n'a pas tout reversé |
| Payée | plus rien n'est dû |
| À rembourser | des articles sont revenus, l'argent n'est pas encore rendu |
| Remboursée | tout est revenu et l'argent est rendu ; les frais de livraison restent payés |

Une commande livrée et pas entièrement payée se retrouve chez le commerçant dans « À encaisser ». Un état « échoué » n'aurait pas de sens pour des espèces : il viendra avec le paiement électronique.

### Ce qu'il faudra ajouter

| Pour | Ce qui existe | Ce qui manque |
|---|---|---|
| Un paiement électronique | la liste des moyens de `config/market.php`, le moyen noté sur chaque commande, l'enregistrement d'un paiement dans la vente, protégé contre les doubles envois | le contrat du prestataire ; un service qui ouvre le paiement et vérifie la signature de sa réponse ; l'état « échoué » ; ce qui arrive au stock d'une commande non payée |
| Un transporteur | les champs transporteur et numéro de colis, les états « expédiée » et « livrée » | le contrat ; un service qui crée l'envoi et lit son avancement ; le choix entre son tarif et celui de la boutique |
| Une commission par commande | `PlatformFee`, et le montant figé sur la commande | le barème ; ce qui se passe après un remboursement ; la facture au commerçant |
| Un abonnement à part | chaque offre dit déjà si elle donne droit à une boutique | le prix des offres |

## Mesures et essais d'intrusion

Faits le 28 décembre 2026 sur une copie jetable, avec la version compilée.

### Vitesse

| Mesure | Avant | Après |
|---|---|---|
| Première visite de `/market` | 631 Ko | 457 Ko |
| Application du commerçant téléchargée par un visiteur | 4,6 Mo (non compressés) | rien |
| Contenu principal de l'accueil affiché, téléphone lent en 3G (1,6 Mbit/s) | 6,6 s | 4,1 s |
| Décalage de la page d'une boutique pendant son chargement | 0,80 | 0 |

Les 6,6 secondes comprennent un script ajouté par l'antivirus du poste de mesure : le gain réel est un peu plus petit.

Avec 20 000 annonces dans 47 boutiques, temps du serveur seul :

| Page | Temps |
|---|---|
| Fiche, boutique, catégorie, recherche exacte | 5 à 50 ms |
| Accueil, page éloignée d'une liste | environ 105 ms |
| Recherche avec une faute de frappe, filtre de prix | environ 250 ms |

La recherche lit toutes les annonces visibles : les règles de sécurité de PostgreSQL empêchent l'usage de l'index des mots proches. À revoir si le nombre d'annonces dépasse largement 20 000.

### Essais d'intrusion

Tous refusés, ou sans effet :

| Essai | Réponse |
|---|---|
| Lire un fichier du serveur par l'adresse d'une photo, `.env`, `.git` | introuvable |
| Ouvrir l'espace, la boutique ou la commande d'un autre | introuvable ou refusé |
| Appeler les adresses du commerçant et de l'administration avec un compte d'acheteur | refusé, sur plus de 200 adresses |
| Prix modifié, quantité nulle ou négative | refusé ; le serveur recalcule |
| Filtres envoyés sous une forme inattendue, page de taille énorme, texte ressemblant à du SQL | refusé ou sans effet |
| Appel depuis un autre site | refusé par le navigateur |

Un test tient la liste fermée des adresses publiques : en ajouter une sans l'écrire dans cette liste le fait échouer. Ces essais ne remplacent pas un test d'intrusion par une personne extérieure.

### Accessibilité

Aucun défaut trouvé par l'outil axe sur huit pages publiques et les quatre onglets de la boutique, en clair, en sombre et en arabe sur un écran de 360 pixels. Un tel outil ne voit pas tout : un essai avec un lecteur d'écran reste à faire.

### Limites

- Deux lettres inversées au début d'un mot court (« mnotre ») ne sont pas retrouvées. Assouplir la recherche ferait apparaître des produits sans rapport.
- Un lien partagé sur un réseau social montre l'adresse, sans la photo ni le titre du produit.
- Une boutique accepte ou refuse une commande entière, pas une partie.
- Un acheteur ne peut pas encore supprimer lui-même son compte.

## Découpage

Les onze étapes sont terminées.

| # | Étape | Terminée quand |
|---|---|---|
| 1 | Architecture | ce document existe |
| 2 | Boutiques | un commerçant ouvre sa boutique, un autre ne peut ni la voir en brouillon ni la modifier |
| 3 | Publication des produits | une annonce avec photos est publiée sans recopier le produit |
| 4 | Interface publique | la vitrine se lit sur téléphone, tablette et ordinateur, en trois langues |
| 5 | Recherche et navigation | recherche, filtres et tris donnent les bons résultats |
| 6 | Panier et commandes | un visiteur commande sans compte, une seule fois, au bon prix |
| 7 | Stock et ventes | deux acheteurs simultanés ne prennent pas la même pièce ; l'acceptation crée la vente |
| 8 | Espace client | compte, adresses, historique, suivi, annulation |
| 9 | Administration | validation, modération, catégories, réclamations, statistiques |
| 10 | Livraison et paiements | tarifs, états de paiement, remboursement |
| 11 | Sécurité, performances, ergonomie | mesures et essais d'intrusion consignés |

## Décisions qui vous reviennent

Chaque ligne a une valeur de départ prudente. Aucune ne bloque le développement.

| Sujet | Valeur de départ | À décider |
|---|---|---|
| Ouverture au public | **fermée** à l'installation | la date d'ouverture |
| Nouvelle boutique | accord de l'administration | garder cet accord, ou ouvrir seul |
| Nouvelle annonce | publiée tout de suite, contrôlée ensuite | accord préalable ou non |
| Offres qui donnent droit à une boutique | toutes | réserver ou non aux offres payantes |
| Commande sans réponse | annulée après 72 heures | le délai |
| Annulation par l'acheteur | tant que la commande n'est pas acceptée | la prolonger ou non |
| Commission, frais | aucun | le modèle économique |
| Paiement électronique | aucun | le prestataire et son contrat |
| Transporteurs | aucun | lesquels, et sous quel contrat |
| Conditions générales, retours, données personnelles | aucun texte imposé | les textes, à faire rédiger par un juriste |

**Point juridique à vérifier avant l'ouverture.** La [loi n° 18-05](https://commerce.gov.dz/fr/reglementation/loi-n-deg-18-05) encadre le commerce électronique : inscription du vendeur au registre, informations obligatoires dans l'offre, site hébergé en Algérie. L'application prévoit les champs (registre du commerce, NIF, adresse, téléphone), mais ne vérifie rien et n'invente aucune règle. Le statut d'une place de marché et le paiement à la livraison demandent l'avis d'un professionnel.
