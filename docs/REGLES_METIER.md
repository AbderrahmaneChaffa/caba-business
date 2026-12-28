# Règles de calcul et de gestion

Ce document décrit ce que l'application applique aujourd'hui, module par module, et le fichier où la règle est écrite. Il s'adresse à la personne qui maintient le code ou vérifie un chiffre.

## Montants

- Tout montant est un nombre décimal exact : `NUMERIC(18,6)` en base, `Brick\Math` en PHP, entiers `BigInt` dans le navigateur. Aucun calcul ne passe par un nombre à virgule flottante.
- Les montants ont 6 décimales, les taux 8. L'arrondi est celui au pair le plus proche.
- Le navigateur ne calcule que des aperçus. Seul le résultat de l'API est enregistré.

## Taux de change

- Un taux s'exprime en dinars pour **une** unité de devise. Le dinar est toujours la devise de base.
- Un taux enregistré ne se modifie pas. Une correction est un nouveau taux.
- Taux proposé dans une saisie, par ordre de priorité ([ExchangeRateService](../backend/app/Services/ExchangeRateService.php)) :
  1. moyenne pondérée des changes du voyage, jusqu'à la date de l'opération ;
  2. taux fixé pour ce voyage ;
  3. taux général de l'entreprise à cette date.

## Voyages

- Le budget est en dinars et comprend la marchandise. Les réserves par catégorie ne peuvent pas le dépasser.
- La devise principale est une simple proposition dans les saisies.
- Changements de statut permis : prévu vers en cours ou annulé ; en cours vers terminé ou annulé ; terminé vers en cours ; annulé vers prévu ([Trip](../backend/app/Models/Trip.php)).
- Un voyage annulé refuse toute opération. Un voyage terminé en accepte encore, car une facture arrive souvent après le retour.
- Un voyage déjà utilisé ne se supprime pas.

## Carnet de change

- Taux obtenu = valeur en dinars du montant remis / montant reçu.
- Coût du change = valeur remise - montant reçu × taux officiel. Exemple : 25 000 DZD pour 100 EUR donnent 250 ; face à 240, le surcoût est de 1 000 DZD, soit 4,17 %.
- Change entre deux devises étrangères : le montant remis est d'abord converti avec le taux auquel cette devise a été obtenue.
- Une opération s'annule avec un motif, sans être effacée. Son taux n'est plus proposé ensuite ([ExchangeNotebook](../backend/app/Services/ExchangeNotebook.php)).

## Achats

Calculs : [TotalsCalculator](../backend/app/Services/TotalsCalculator.php). Enregistrement et paiements : [PurchaseService](../backend/app/Services/PurchaseService.php).

- Ligne = quantité × prix − remise. Le prix vaut pour une unité achetée, pour une pièce ou pour toute la ligne. La remise est un pourcentage ou un montant, jamais les deux.
- Total = somme des lignes − remise globale + transport + taxe + autres frais **facturés par ce fournisseur**. Les frais de voyage, de fret et de douane payés à d'autres sont des dépenses, pas des achats.
- La remise globale et les frais se répartissent entre les lignes selon leur valeur (selon la quantité si toutes valent zéro). Le reste d'arrondi va à la plus grosse part : la somme des lignes égale exactement le total, en devise et en dinars ([Allocator](../backend/app/Services/Allocator.php)).
- La taxe est un montant saisi. Aucun taux n'est appliqué ni supposé.
- **Le taux est recopié sur l'achat.** Il ne change que si on saisit un autre taux ou une autre devise. Un taux utilisé par un achat ne se supprime pas.
- Une ligne non modifiée garde son nombre de pièces, même si le contenu du carton change ensuite sur la fiche du produit.
- Statuts : brouillon vers commandé, reçu ou annulé ; commandé vers reçu, en une ou plusieurs fois, ou annulé ; reçu vers commandé ; annulé vers brouillon ([Purchase](../backend/app/Models/Purchase.php)).
- Brouillons et achats annulés ne comptent ni dans le budget, ni dans les totaux. Dès la première réception, l'achat est verrouillé, sauf son numéro de facture et ses remarques.
- Paiement : uniquement sur un achat commandé ou reçu, sans dépasser le reste à payer. Versé dans une autre devise, il faut indiquer le montant accepté par le fournisseur. Le total d'un achat ne peut pas descendre sous le montant déjà payé.
- Écart de change = dinars payés − montant payé × taux de l'achat. Il est montré à part : le coût de revient utilise le taux de l'achat.
- Annuler un achat ou un paiement demande un motif. Un achat payé s'annule après ses paiements.

Pas encore géré : retour au fournisseur.

## Dépenses et répartition

Saisie et approbation : [ExpenseService](../backend/app/Services/ExpenseService.php). Répartition : [CostUpdater](../backend/app/Services/CostUpdater.php).

- Une dépense est payée à quelqu'un d'autre que le fournisseur. Son taux est recopié, comme pour un achat.
- Rattachée à un achat, elle ne pèse que sur lui. Rattachée à un voyage, elle se partage entre tous ses achats commandés ou reçus. Sans rattachement, c'est un frais général : il compte dans les charges, dans le coût d'aucun produit.
- **Seule une dépense approuvée compte.** Une personne qui a le droit d'approuver approuve en enregistrant ; pour les autres, la dépense attend. Si elles modifient une dépense approuvée, elle repasse en attente.

| Répartition | Base de calcul |
|---|---|
| Selon la valeur | valeur de la ligne en dinars ; la quantité si toutes valent zéro |
| Selon la quantité | nombre de pièces, soit le même montant par pièce |
| Selon le poids, le volume | pièces × poids ou volume de la fiche du produit |
| À la main | parts saisies dans la devise de la dépense ; leur somme doit être exacte |
| Ne pas répartir | la dépense compte dans le voyage, dans le coût d'aucun produit |

- La somme des parts égale la dépense au millionième près. Le reste d'arrondi va à la plus grosse part.
- Méthode proposée : celle de la catégorie si les fiches la permettent, sinon la valeur.
- Un poids ou un volume manquant est refusé, en nommant les produits. Si c'est un achat ajouté ensuite qui en manque, l'achat s'enregistre et la dépense est marquée « À répartir ».
- Les parts sont recalculées dans la même transaction que l'achat ou la dépense modifiés. Des parts saisies à la main ne sont jamais ajustées seules : si le compte n'y est plus, la dépense est signalée.
- Une dépense approuvée ne se supprime pas : elle s'annule avec un motif, définitivement.
- Ordre des verrous en base : achat, voyage, dépenses, puis espace (numérotation). Un nouveau module doit le respecter, sinon deux saisies simultanées se bloquent.

## Coût de revient

Calcul : [LandedCostRecorder](../backend/app/Services/LandedCostRecorder.php). Lecture : [LandedCostReport](../backend/app/Services/LandedCostReport.php).

- **Coût d'une ligne = sa valeur en dinars + ses parts de dépenses approuvées.** Divisé par le nombre de pièces, il donne le coût par pièce. Divisé aussi par le taux de l'achat, il donne ce coût dans la devise de l'achat.
- Exemple de référence : 400 pièces à 100 EUR et 485 EUR de frais, au taux de 250, soit 146 250 DZD, **365,625 DZD** ou 1,4625 EUR par pièce.
- Coût d'un voyage = coût de ses achats + dépenses qu'aucun produit ne porte.
- **Une version ne se modifie jamais.** Elle est ajoutée dans la transaction qui a changé un montant, avec la date et l'auteur. Corriger une remarque ou un fournisseur n'en crée pas.
- Un achat annulé ou remis en brouillon n'a plus de coût en vigueur ; ses versions restent.

| État | Sens |
|---|---|
| Incomplet | une dépense du voyage ou de l'achat attend une approbation ou une répartition |
| Estimé | rien ne manque, mais une dépense au moins est une estimation |
| Réel | toutes les dépenses connues sont comptées et réelles |

- « Réel » ne garantit pas qu'une facture n'arrivera plus : tant que le voyage n'est pas terminé, l'écran le rappelle.
- `php artisan costs:refresh` recalcule tout et n'écrit rien quand les coûts sont justes.

## Stock

Réceptions : [ReceptionService](../backend/app/Services/ReceptionService.php). Entrées et sorties : [StockLedger](../backend/app/Services/StockLedger.php), seul à écrire dans les lots. Corrections et transferts : [StockService](../backend/app/Services/StockService.php).

- Le stock se compte dans l'unité de base du produit. Il se remplit à la réception d'un achat, jamais à la commande.
- Un **lot** est un ensemble de pièces arrivées ensemble, dans un dépôt, au même coût. **La valeur du stock est la somme des lots restants.**
- Le plus ancien lot sort en premier, selon sa date d'arrivée.

| Coût des pièces vendues | Ce que vaut une pièce |
|---|---|
| Premier arrivé, premier vendu | le coût de revient de son propre lot |
| Coût moyen | valeur restante ÷ quantité restante, recalculé à chaque arrivée |

- La méthode se choisit par produit et ne change que lorsque son stock est vide.
- **Le stock ne peut pas être négatif.** La base le refuse, même si deux sorties partent au même instant.
- Un mouvement ne se modifie pas et ne s'efface pas : une erreur se corrige par un nouveau mouvement.
- Réception partielle : le reste arrive plus tard, ou n'arrivera pas. Les pièces manquantes gardent leur part du coût, elles ne renchérissent pas les autres.
- Annuler une réception, ou rouvrir l'achat, n'est possible que si aucune de ses pièces n'est sortie ou n'a changé de dépôt. Sinon, il faut corriger le stock.
- Une dépense approuvée après la réception ne change le coût que des pièces encore en stock.
- Correction : quantité comptée, retrait ou ajout, toujours avec une raison. Un ajout sans coût prend le dernier coût connu du produit ; s'il n'y en a pas, il faut le saisir.
- Transfert : les pièces gardent leur coût et leur date d'arrivée. En route, elles comptent dans la valeur du stock mais ne sont disponibles nulle part.
- Le premier dépôt se crée seul. Le dépôt par défaut ne se supprime pas, un dépôt qui contient de la marchandise non plus.
- Alerte : quand le total disponible, tous dépôts confondus, atteint le seuil du produit ou passe dessous. Seuil vide ou produit archivé : aucune alerte.
- Un produit dont le stock n'est pas suivi (service, emballage) n'apparaît pas dans le module.
- Les coûts et la valeur ne sont envoyés qu'aux rôles qui voient les coûts de revient.
- Ordre des verrous en base : achat, voyage, dépenses, espace, puis produits (triés par identifiant) et lots, toujours en dernier.
- `php artisan stock:receive-past` fait entrer en stock les achats déjà reçus avant l'arrivée de ce module. À lancer une fois après la migration ; relancée, elle n'ajoute rien.

Pas encore géré : retour au fournisseur, et validation d'une correction par une deuxième personne.

## Clients et ventes

Ventes et paiements : [SaleService](../backend/app/Services/SaleService.php). Retours : [SaleReturnService](../backend/app/Services/SaleReturnService.php).

- Une vente est toujours en dinars. Ses totaux se calculent comme ceux d'un achat : remise par ligne ou globale, livraison, taxe saisie à la main.
- Un brouillon ne sort rien du stock et ne compte nulle part. Il se modifie ou se supprime. Il se confirme depuis son formulaire.
- **Confirmer sort les pièces du stock et fige leur coût.** Si une seule ligne manque de stock, rien n'est enregistré.
- Une ligne prend ses pièces dans les lots les plus anciens. Si elle en traverse deux, elle porte le coût de chacun. Une dépense ou un taux ajouté plus tard ne change plus ce coût.
- Produit dont le stock n'est pas suivi : dernier coût de revient connu, ou zéro s'il n'a jamais été acheté.
- Bénéfice brut = marchandise vendue − son coût. La marchandise vendue s'entend après remises, sans livraison ni taxe.
- **Marge et taux de marque sont deux chiffres différents** ([Margin](../backend/app/Support/Margin.php)) : la marge divise le bénéfice par le prix de vente, le taux de marque par le coût. 100 DA de coût vendus 125 DA : marge 20 %, taux de marque 25 %.
- Le coût, le bénéfice et la marge ne sont envoyés qu'aux rôles qui voient les coûts de revient.
- Une vente sans client doit être payée en entier à la confirmation. Avec un client, le reste devient une créance, à échéance si une date est donnée.
- Le plafond de crédit d'un client est un avertissement. Il ne bloque pas la vente.
- Un paiement ne dépasse pas le reste à payer. Il s'annule avec un motif, sans être effacé.
- Une vente confirmée ne se modifie plus, sauf son échéance et ses remarques. Pour la corriger, on la rouvre : les pièces reviennent en stock. Il faut d'abord annuler ses paiements et ses retours.

### Retours

- Un retour rend au client la part exacte de sa ligne, remise globale et taxe comprises. La livraison n'est pas rendue. Le dernier retour prend le reste d'arrondi.
- Les pièces reviennent en stock au coût auquel elles étaient sorties, les dernières sorties en premier.
- Une pièce abîmée ne revient pas en stock : son coût reste à la charge de la vente.
- Le retour diminue d'abord ce que le client doit. Ce qu'il a payé en trop lui est rendu par un remboursement, jamais au-delà.
- Un retour s'annule tant que ses pièces sont encore en stock.

Pas encore géré : acompte sur un brouillon, geste commercial sans retour de marchandise, paiement global réparti sur plusieurs ventes, suivi de la livraison, vente en devise.

## Boutique en ligne

La [conception de Caba Market](CABA_MARKET.md) explique le pourquoi. Voici les règles appliquées.

### Boutique

- Une boutique par espace. Elle est visible si elle est ouverte, si l'accès de l'espace est complet et si son offre comprend la vente en ligne.
- Pour demander l'ouverture, il faut un nom, un téléphone, une wilaya, une adresse, et au moins la livraison ou le retrait. La livraison demande un tarif pour une wilaya au moins.
- L'administration accepte ou renvoie la demande avec un motif. Un réglage permet d'ouvrir sans accord.
- L'adresse web ne change plus après la première ouverture.
- Une boutique suspendue par l'administration ne peut pas être rouverte par son propriétaire.

### Annonce

- Un produit a une seule annonce, dans une seule unité de vente. L'annonce cite le produit : ni le stock ni le coût n'y sont recopiés.
- Le prix public se saisit dans l'annonce. Changer le prix de vente interne ne le change pas.
- Une promotion est toujours plus basse que le prix public. Hors de ses dates, le prix public s'applique.
- Disponible en ligne = stock du dépôt de la boutique, en unités de vente entières, sans dépasser la quantité maximale choisie. Sans dépôt choisi, c'est le dépôt par défaut.
- La quantité maximale baisse à chaque vente en ligne. Elle est enregistrée seulement si on la modifie, pour ne pas effacer une vente arrivée pendant la saisie.
- Pour publier, il faut un produit actif et vendable, un prix, une catégorie et une photo. Un produit à variantes demande au moins une variante proposée. Une annonce en ligne garde toujours au moins une photo.
- Un produit archivé ou supprimé retire son annonce de la vitrine.
- Une annonce retirée par l'administration ne se modifie plus et ne se republie pas.

### Photos

- JPEG, PNG ou WebP, 10 Mo au plus, 8 par produit. Le serveur contrôle le contenu, redessine l'image en deux tailles et ne garde pas l'original.
- L'adresse publique d'une photo est tirée au hasard et ne contient aucun identifiant interne.
- Les photos comptent dans l'espace de stockage de l'offre.

## Commandes en ligne

Panier : [Basket](../backend/app/Market/Basket.php). Envoi : [Checkout](../backend/app/Market/Checkout.php). Suite de la commande : [OrderService](../backend/app/Market/OrderService.php).

### Panier et envoi

- Le navigateur envoie des articles et des quantités. Prix, frais, disponibilité et total viennent toujours du serveur.
- Une commande par boutique. Un panier de trois boutiques en crée trois, toutes ensemble ou aucune.
- Si le total a changé depuis l'affichage, rien n'est enregistré : la personne voit le nouveau montant et décide.
- Livraison : tarif de la wilaya choisi par la boutique, offert à partir du montant qu'elle a fixé. Une wilaya sans tarif n'est pas livrée. Changer un tarif ne touche pas les commandes déjà passées.
- 50 articles différents au plus par panier, 999 pièces par article, et cinq commandes sans réponse par téléphone et par boutique.
- Un envoi répété, après une coupure par exemple, redonne la première commande.

### Réservation et stock

- **Une commande en attente réserve ses pièces.** Disponible = stock − réservé, pour les ventes en magasin, les transferts et la vitrine.
- Une correction de stock peut descendre sous le réservé, car elle constate un fait. La commande est alors signalée et ne peut pas être acceptée tant que le stock manque.
- Sans réponse dans le délai (72 heures au départ, réglable par l'administration), la commande s'annule et ses pièces se libèrent.

### Décisions du commerçant

- Accepter crée le client s'il n'existe pas (reconnu par son téléphone), crée la vente et sort les pièces du stock à leur coût. Une fiche client existante n'est jamais modifiée.
- Refuser ou annuler demande un motif, que l'acheteur lit.
- Annuler après acceptation annule la vente et rend les pièces au stock, au même coût.
- La vente suit la commande : son état ne se change pas depuis le module Ventes. Paiements, retours et facture s'y font normalement.
- Une acceptation est entière : on n'accepte pas une partie des articles.
- Une commande livrée sans être payée reste dans « À encaisser », jusqu'à son dernier dinar. C'est le cas d'un livreur qui reverse l'argent plus tard.
- Un colis non remis s'annule, et ses pièces reviennent en stock. Un acompte déjà reçu s'annule d'abord dans la vente.
- Un retour complet rend le prix des articles. Les frais de livraison restent dus.
- Caba Market ne prend aucune commission.

### Ce que l'acheteur peut faire

- Annuler tant que la boutique n'a pas répondu. Ensuite, il l'appelle.
- Suivre sa commande avec le lien reçu, ou avec le numéro et le téléphone. Cela fonctionne aussi quand Caba Market est fermé.
- Recevoir un e-mail à chaque étape utile, s'il a donné une adresse.

### Compte de l'acheteur

- Il n'est jamais obligatoire. Il sert à retrouver ses commandes et à ne plus ressaisir son adresse.
- S'inscrire sur Caba Market ne crée pas d'espace de travail et n'entame aucun essai. L'inscription des acheteurs suit l'ouverture de Caba Market ; celle des commerçants garde son propre réglage. Un compte d'acheteur ne peut pas ouvrir un espace quand les inscriptions des commerçants sont fermées.
- Un commerçant ou un employé achète avec son compte habituel. Il y voit ses achats, jamais les commandes reçues par sa boutique.
- La commande passée juste avant de créer le compte s'y ajoute seule. Une autre s'ajoute depuis sa page de suivi.
- Dix adresses au plus, dont une habituelle qui remplit la commande suivante. Une commande garde l'adresse qu'elle avait : modifier ou supprimer une adresse ne la change pas.
- La suppression d'un compte par la personne elle-même n'est pas encore proposée.

### Prévenir le commerçant

- Une notification par commande, pour les membres qui peuvent les traiter. L'e-mail part aussitôt et regroupe les commandes reçues en dix minutes. Chacun peut l'arrêter dans Notifications > Mes choix.
- Une réclamation et chacune de ses suites préviennent les mêmes personnes, de la même façon.

### Réclamations

- L'acheteur peut réclamer dès que la boutique a accepté sa commande : une réclamation ouverte à la fois, trois au plus par commande.
- L'acheteur, la boutique et Caba Market écrivent dans le même échange. L'acheteur reçoit un e-mail à chaque réponse, s'il a donné une adresse.
- L'acheteur la clôt quand son problème est réglé. L'administration peut aussi la clore, avec une explication que les deux lisent. La boutique ne peut pas la clore elle-même.
- Une réclamation ne change ni la commande, ni la vente, ni le stock. Un remboursement ou un retour s'enregistre dans la vente.

### Signalements

- Tout visiteur peut signaler une annonce ou une boutique, avec ou sans compte. Seule l'administration le lit.
- Au-delà de vingt signalements ouverts sur la même annonce, les suivants ne s'ajoutent plus : le problème est déjà connu.

## Factures, avoirs et créances

Émission et numérotation : [InvoiceService](../backend/app/Services/InvoiceService.php). Contenu imprimé : [InvoiceContent](../backend/app/Services/InvoiceContent.php).

- Seule une vente confirmée se facture, une fois. Un retour sur une vente facturée se corrige par un avoir.
- **Les numéros se suivent sans trou ni doublon**, par entreprise et par année : `FAC-2026-0001`, `AV-2026-0001` pour les avoirs. Le début du numéro se choisit dans les paramètres. Le premier numéro de l'année aussi, tant qu'aucune facture n'est faite.
- Une facture ne peut pas être datée avant la vente, ni avant la dernière facture émise : l'ordre des dates suit celui des numéros.
- **Une facture émise ne change plus**, même si le client, les paramètres ou le logo changent ensuite. La base de données le refuse, pas seulement l'application.
- Une erreur se corrige en annulant la facture avec un motif. Elle reste consultable, barrée, et son numéro n'est pas réutilisé. Un avoir s'annule avant sa facture.
- Une vente facturée ne se rouvre pas et ne s'annule pas tant que sa facture est en vigueur.
- Le devis (brouillon) et le bon de livraison (vente confirmée) s'impriment à la demande. Ils ne sont ni numérotés ni conservés. Le bon de livraison ne porte pas de prix.
- Documents en français, arabe ou anglais. Le montant en toutes lettres est écrit en français, sur les factures en français.
- Une facture s'envoie par e-mail, en pièce jointe : 50 envois par jour et par entreprise. Les réponses vont à l'adresse de l'entreprise.

**Mentions légales et taxes : rien n'est imposé ni vérifié.** L'application imprime les mentions que l'entreprise a remplies (RC, NIF, NIS, article d'imposition…) et le montant de taxe saisi dans la vente, sans appliquer aucun taux. Chaque commerçant doit confirmer avec son comptable ce que la réglementation lui demande.

### Créances

- Une créance est ce qui reste à payer sur une vente confirmée avec un client.
- Son retard se compte depuis l'échéance, ou depuis la date de vente si aucune échéance n'est donnée. Tranches : pas encore dû, 1 à 30 jours, 31 à 60, 61 à 90, plus de 90.

## Prix de vente

Calcul : [PriceCalculator](../backend/app/Services/PriceCalculator.php). Conseils et prix décidés : [PriceAdvisor](../backend/app/Services/PriceAdvisor.php).

- **Prix conseillé = coût d'une pièce ÷ (1 − marge visée), toujours arrondi vers le haut.** Exemple de référence : 365,625 DZD à 30 % de marge donnent 522,32, donc **550 DZD** arrondi aux 50 supérieurs.
- La marge visée se rapporte au prix de vente, de 1 à 95 %. Par défaut 30 % et un arrondi aux 50 DA. Chaque entreprise change ces deux valeurs.
- Le coût de départ se choisit :
  - le dernier arrivage : le coût de revient du dernier achat commandé, reçu ou non ;
  - la moyenne du stock : ce qu'ont coûté les pièces encore à vendre ;
  - un autre coût, saisi pour essayer un prix avant d'acheter.
- **Un conseil ne change jamais un prix.** Une personne le reprend ou en saisit un autre.
- Un prix se décide par produit ou par variante, et par unité de vente (pièce, paquet, carton). Une variante sans prix à elle prend ceux de son produit.
- Un nouveau prix remplace l'ancien, qui reste dans l'historique avec le coût connu ce jour-là et le nom de la personne.
- Une vente propose le prix décidé. Le vendeur peut le changer. Il voit le prix, jamais le coût si son rôle ne l'y autorise pas.
- Dans la liste des prix, la marge se calcule sur le prix le plus bas ramené à la pièce : vendu au carton, un article peut rapporter moins qu'à la pièce.

## Rentabilité

Calcul : [ProfitReport](../backend/app/Services/ProfitReport.php). Rien n'est recopié : tout se recalcule à la lecture, depuis les opérations.

| Ligne | Ce qu'elle contient |
|---|---|
| Bénéfice brut | ventes à leur date, moins retours à la leur, moins le coût figé des pièces |
| Frais arrivés après la vente | écart entre le coût de revient actuel et celui figé, sur les pièces déjà vendues, compté à la date de la vente |
| Pertes de stock | corrections de stock, sauf le stock de départ |
| Autres dépenses | dépenses approuvées, pour la seule part qu'aucun produit ne porte |
| **Bénéfice net** | brut moins les trois lignes précédentes |

- Une dépense répartie sur des produits est déjà dans leur coût : elle n'est jamais comptée deux fois.
- Les frais arrivés après la vente ne se calculent pas pour un produit au coût moyen : ses pièces ne viennent plus d'un achat précis.
- **Le bénéfice n'est pas l'argent en caisse.** L'argent reçu et versé est montré à part, à la date des paiements. Une dépense y est considérée comme payée à sa date. Les opérations de change n'y figurent pas.
- Une période va jusqu'à cinq ans.

Pour un voyage, trois chiffres à ne pas confondre :

| Chiffre | Sens |
|---|---|
| Bénéfice sur les pièces vendues | leurs ventes moins leur coût |
| Résultat à ce jour | toutes les ventes moins tout ce que le voyage a coûté : négatif tant qu'il n'est pas remboursé |
| Résultat prévu | le précédent, plus ce qui reste à vendre au prix décidé le plus bas. Les pièces sans prix ne comptent pas |

- Un voyage annulé ne figure pas dans la comparaison.
- Prix conseillés et rentabilité laissent voir les coûts : ces écrans demandent aussi le droit de voir les coûts de revient.

Le bénéfice par client se lit dans le rapport des ventes. Pas encore géré : impôt sur le bénéfice (à voir avec un comptable).

## Rapports et exports

Code : [Report](../backend/app/Reports/Report.php) et [ReportFile](../backend/app/Services/ReportFile.php). Quinze rapports, un seul moteur.

**Un total, ses groupes et ses opérations viennent de la même lecture.** Chaque montant s'ouvre donc sur les opérations qui le composent, et leur somme est la même. Les ventes sont lues par [SoldLines](../backend/app/Services/SoldLines.php), que la page Rentabilité utilise aussi.

| Rapport | Ce qu'il compte | À quelle date |
|---|---|---|
| Résultat par mois | les lignes de la page Rentabilité | celle de chaque opération |
| Comparaison des voyages | tout ce qu'un voyage a coûté et rapporté, hors voyages annulés | depuis le début |
| Trésorerie | argent reçu et versé ; une dépense est payée à sa date | celle du paiement |
| Ventes | ventes confirmées ; un retour compte en moins | celle de la vente, ou du retour |
| Achats, dépenses, change, corrections de stock | achats commandés, dépenses approuvées, opérations non annulées | celle de l'opération |
| Créances, à payer, valeur du stock | ce qui reste | aujourd'hui |
| Relevé de compte client | ventes, retours, paiements et remboursements, avec le solde après chacun | celle de chaque opération |
| Clients, fournisseurs, produits | fiches et totaux | aujourd'hui |

- **Deux montants pour une vente** : « Ventes » est le prix des marchandises, celui qui sert au bénéfice ; « Facturé » ajoute la taxe et la livraison. Par produit ou par voyage, seul le premier a un sens.
- Des pièces de produits différents ne s'additionnent pas. La quantité n'apparaît que pour un produit ou un article.
- « À payer aux fournisseurs » est converti en dinars au taux de l'achat : le taux du paiement à venir n'est pas connu.
- Le résultat par mois va jusqu'à cinq ans ; les autres rapports remontent au début.
- Chaque rapport vérifie le droit de voir ce qu'il contient. Un vendeur lit les ventes sans les coûts ni le bénéfice.

Exports :
- **Excel** : 20 000 lignes au plus. Les cellules gardent toutes les décimales, l'affichage est arrondi au centime. Un texte saisi, même « =1+1 », reste un texte.
- **PDF** : 500 lignes au plus, en français, arabe ou anglais.
- « Tout exporter » réunit dans un classeur tous les rapports que la personne peut lire, sauf le relevé, qui dépend d'un client.
- Exporter demande un droit à part. Chaque export est inscrit au journal de l'espace, avec son auteur. 5 exports par minute et par personne.
- Toutes les offres peuvent exporter.

À l'écran, dans les PDF et dans l'API, un montant s'arrondit au pair : 9 653,125 s'écrit partout 9 653,12.

## Assistant de saisie

Code : [Assistant](../backend/app/Services/Assistant.php) et [EntryReader](../backend/app/AI/EntryReader.php).

**Le service d'IA lit, l'application vérifie, la personne enregistre.** L'assistant ouvre le formulaire habituel, déjà rempli. Il ne crée, ne modifie et ne valide rien.

- **Aucun calcul par l'IA.** Elle relève des quantités et des prix ; les totaux, les conversions et les taux viennent de Laravel. À une question (« combien me doit Karim ? »), elle dit seulement de quoi il s'agit, et l'application affiche ses propres chiffres.
- **Ce qui part** : la phrase, ou la photo, avec les listes d'unités, de devises et de catégories de dépenses. Jamais les clients, fournisseurs, produits ou montants enregistrés. Le rapprochement des noms se fait sur notre serveur.
- **Un nom proche n'est retenu que s'il n'y a pas de doute.** Sinon les fiches possibles sont proposées. Un nom inconnu peut être créé en un clic, sans quitter la saisie.
- Une valeur impossible (nombre négatif, date à venir, unité inconnue) est laissée vide, pas devinée.
- Le formulaire signale : un total imprimé différent des lignes, une facture ou un fichier déjà enregistrés, un conditionnement différent de la fiche, un montant peut-être dit en centimes, une vente annoncée en devise.
- La photo ou le PDF lu se joint à l'achat ou à la dépense au moment de l'enregistrement. 3 pages au plus. La photo est réduite dans le navigateur avant l'envoi.
- **Les droits restent les mêmes.** Sans le droit de créer une vente, l'assistant n'en prépare pas. Sans le droit de voir une fiche, il ne dit pas si elle existe.
- La dictée utilise la reconnaissance vocale du navigateur, qui peut transmettre le son à son éditeur. Le texte dicté s'affiche et se corrige avant l'envoi.

Selon l'offre : phrases écrites dès « Starter », dictée et photos avec « Pro » et « Business ». Chaque offre a un nombre de jetons par mois (un jeton est un petit morceau de texte ou d'image). Le compteur repart le 1er du mois ; la dernière lecture du mois peut dépasser un peu. 20 demandes par minute au plus pour un espace.

L'administration de la plateforme peut couper l'assistant pour tous. Sans clé valable, chaque fonction d'IA est annoncée « Bientôt disponible » et aucun appel ne part ([features.php](../backend/config/features.php)). Dans tous les cas, la saisie à la main fonctionne.

Pour le mettre en service : écrire la clé dans `NVIDIA_API_KEY` (`backend/.env`), puis vérifier. La commande lit deux phrases et un reçu fabriqués, compare le résultat attendu et n'affiche jamais la clé :

```bash
docker compose restart php-fpm queue-worker
docker compose exec php-fpm php artisan ai:check
```

## Équipe et droits

- Un espace a un seul propriétaire. Ce rôle ne se donne pas et l'accès du propriétaire ne se modifie pas.
- Personne ne change son propre rôle ni son propre accès.
- On ne peut donner un rôle que s'il n'est pas supérieur au sien et s'il ne contient aucun droit que l'on n'a pas. La même règle s'applique à la création d'un rôle.
- Les cinq rôles communs (propriétaire, administrateur, gestionnaire, comptable, employé) sont identiques pour toutes les entreprises et ne se modifient pas. Une entreprise peut créer les siens.
- Une invitation est valable 7 jours, pour une seule adresse. Renvoyer une invitation remplace le lien précédent.
- Ouvrir le lien prouve que l'adresse appartient à la personne : elle n'a pas à la confirmer une seconde fois. Une personne connectée avec un autre compte ne peut pas l'accepter.
- Une place = un membre actif ou une invitation en cours. La limite de l'offre est vérifiée à l'invitation, au renvoi d'une invitation expirée, à l'acceptation et au retour d'un membre suspendu.
- Retirer ou suspendre une personne coupe son accès aussitôt. Ce qu'elle a saisi reste, à son nom.
- Le journal enregistre les créations, modifications et suppressions, avec leur auteur. Il ne contient jamais le lien d'une invitation. Seuls le propriétaire et l'administrateur le lisent.
- Les totaux d'un espace sont toujours en dinars. Le fuseau horaire sert à déterminer la date du jour.

## Saisie hors connexion

**Ce qui marche sans connexion** : créer un achat ou une dépense, avec ses photos. Tout le reste demande une connexion, et l'écran le dit.

**Préparer l'appareil**
- Il faut s'être connecté avec « Se souvenir de moi » coché, et avoir ouvert l'application une fois avec du réseau.
- L'appareil garde alors la session, les devises, unités, catégories, fournisseurs, voyages et les 500 produits les plus récents. Ces listes s'effacent à la déconnexion.
- Sans « Se souvenir de moi », rien de cela n'est gardé : l'appareil est considéré comme partagé.

**Envoi**
- Une saisie part dès que la connexion revient, à l'ouverture de l'application, puis toutes les minutes tant qu'il en reste. Un bouton l'envoie aussitôt.
- Chaque saisie a un identifiant unique, créé sur l'appareil. Le serveur l'enregistre dans la même transaction que l'opération : une saisie envoyée deux fois n'en crée qu'une, même si la première réponse s'est perdue. Il garde ces identifiants 180 jours.
- La même protection couvre les ventes, paiements, retours, réceptions, opérations de change, corrections et transferts de stock saisis en ligne.
- Le serveur refait tous les contrôles et tous les calculs. Les droits et l'offre sont ceux du moment de l'envoi.

**Refus et conflits**
- Une saisie refusée reste sur l'appareil avec la raison du refus. On la corrige ou on la supprime.
- Il y a conflit quand le serveur a déjà enregistré cette saisie, avec un autre contenu, ou qu'elle a été supprimée depuis. La version du serveur est conservée. L'écran montre les différences et propose d'enregistrer aussi la sienne, comme une nouvelle opération.
- Une photo refusée n'annule pas la saisie : la fiche signale qu'il faut la joindre à nouveau.

**Sur l'appareil**
- Une saisie n'est visible que par la personne qui l'a faite.
- Se déconnecter avec des saisies en attente affiche un avertissement. Elles restent sur l'appareil et partent à la prochaine connexion de cette personne.
- Une fois envoyée, seul un résumé reste, pendant 7 jours.

## Notifications

**Qui est prévenu**

| Événement | Personnes prévenues |
|---|---|
| Dépense à approuver | Celles qui peuvent approuver, sauf l'auteur |
| Décision sur une dépense | Son auteur |
| Ventes dont l'échéance est passée | Celles qui gèrent les paiements des ventes |
| Achats attendus et non reçus | Celles qui réceptionnent les achats |
| Produits au seuil d'alerte | Celles qui voient les alertes de stock |
| Nouveau membre | Celles qui gèrent l'équipe |
| Demande d'accès du support | Celles qui gèrent l'espace |
| Abonnement et paiements | Le propriétaire |
| Décision sur la boutique ou une annonce | Celles qui gèrent la boutique ou les annonces |
| Commande en ligne, annulation, réclamation | Celles qui traitent les commandes en ligne |

- Le droit est vérifié à l'envoi et à la lecture : un membre qui change de rôle ne voit plus les notifications de son ancien rôle.
- Ventes en retard, achats attendus et stock bas sont vérifiés une fois par jour, à partir de 8 h dans le fuseau de l'espace. On est prévenu quand il y a du nouveau, puis une fois par semaine tant que cela dure.
- Chacun choisit, pour chaque événement, l'application et l'e-mail. L'e-mail est désactivé au départ, sauf pour une nouvelle commande en ligne et une réclamation ; activé, il réunit tout en un seul message par jour.
- Une notification est effacée après 180 jours.

**Relancer un client**
- L'application n'écrit jamais à un client d'elle-même. Le bouton « Relancer » ouvre WhatsApp, un SMS ou un e-mail déjà rédigé, avec le montant dû ; le commerçant relit et envoie.

## Abonnement

**Ce que l'accès permet**

| Situation | Lire et exporter | Enregistrer |
|---|---|---|
| Essai en cours, offre payée, offre gratuite | Oui | Oui |
| Période payée finie depuis 7 jours au plus | Oui | Oui, avec un avertissement |
| Période payée finie depuis plus de 7 jours | Oui | Non |
| Essai fini | Oui | Non |
| Espace résilié ou suspendu par l'administration | Non | Non |

- En lecture seule, il reste possible de payer, de changer d'offre, de retirer une personne de l'équipe et de fermer un accès du support. Tout le reste est refusé par l'API, pas seulement caché.
- Rien n'est jamais supprimé, ni à l'expiration ni en passant à une offre plus petite. Ce qui dépasse la limite reste lisible ; on ne peut plus en ajouter.

**Changer d'offre**
- Offre plus chère, ou première offre payée : elle commence quand l'administration valide le paiement. Les jours d'essai restants s'ajoutent. Les jours déjà payés et non utilisés sont déduits du prix, au prorata, au dinar supérieur.
- Si les jours déjà payés valent plus que la nouvelle offre, rien n'est à payer et la période s'allonge d'autant.
- Offre moins chère, autre période de paiement ou arrêt : à la fin de la période payée. Le changement s'annule tant qu'il n'a pas eu lieu.
- L'offre gratuite n'a pas de fin. Un espace en lecture seule peut y passer aussitôt.
- L'équipe doit tenir dans la nouvelle offre. Sinon le changement est refusé et l'écran dit combien de personnes retirer.

**Payer**
- Le montant est toujours calculé par le serveur, jamais reçu du navigateur.
- Le paiement se fait par virement : l'écran donne le compte à créditer et le motif à recopier, puis demande le justificatif (photo ou PDF).
- Un seul paiement ouvert à la fois. Tant que rien n'est envoyé, choisir une autre offre le remplace. Un paiement en vérification bloque les autres jusqu'à la réponse.
- Un justificatif refusé affiche son motif et peut être remplacé. Les fichiers précédents sont conservés.
- Renouveler avant la fin ajoute une période à la suite. Payer en retard ouvre une période à la date de validation : les jours en lecture seule ne sont pas facturés.
- Seul le propriétaire paie et change d'offre. L'administrateur et le gestionnaire voient l'abonnement et les paiements.

**Vérifier un paiement (administration)**
- Le compte à créditer se saisit dans Administration > Réglages. Tant qu'il est vide, l'écran demande au commerçant de ne rien virer.
- Accepter demande le montant réellement reçu. Un montant différent de celui attendu est signalé, sans bloquer.
- Accepter sans justificatif demande une note. Refuser demande un motif, envoyé au commerçant.
- « Reçu » additionne les montants saisis à l'acceptation, au mois de l'acceptation.
- Chaque décision est inscrite au journal de la plateforme.

**Rappels par e-mail au propriétaire** : 3 jours avant la fin de l'essai, 7 jours avant la fin d'une période payée, à la fin de chacun, et à chaque décision sur un paiement. Une seule fois par échéance.

**Fonctions selon l'offre** : assistant, dictée, lecture de photos et enregistrement des opérations de change. Les autres modules sont ouverts à toutes les offres, dans leurs limites de voyages, de produits, de personnes et de fichiers.

## Administration de la plateforme

Le rôle `SuperAdmin` appartient à la plateforme, pas à un espace. Il se donne et se retire uniquement depuis le serveur :

```bash
docker compose exec php-fpm php artisan platform:admin grant adresse@exemple.com   # donner
docker compose exec php-fpm php artisan platform:admin revoke adresse@exemple.com  # retirer
docker compose exec php-fpm php artisan platform:admin reset-2fa adresse@exemple.com  # téléphone perdu
docker compose exec php-fpm php artisan platform:admin list
```

- L'administration reste fermée tant que la double authentification n'est pas activée. Une session d'administrateur dure 4 heures.
- Un code ne sert qu'une fois. Après 10 codes faux en 15 minutes, il faut patienter jusqu'à la fin du quart d'heure. Chaque code de secours ne sert qu'une fois.
- Un `SuperAdmin` voit des nombres (voyages, produits, personnes), jamais un montant, un nom de fournisseur ou un produit. Caba Market fait exception pour ce que les boutiques publient elles-mêmes, et pour le numéro, l'état et le total des commandes en ligne ([détail](CABA_MARKET.md#administration)).
- Pour lire les voyages, achats et dépenses d'un commerçant, il envoie une demande avec un motif. Le propriétaire ou un administrateur de l'espace accepte ou refuse. L'accès dure 24 heures, en lecture seule, et peut être arrêté à tout moment. Chaque lecture est enregistrée.
- Prix, limites et réglages décidés dans l'administration sont conservés à chaque mise en ligne d'une nouvelle version.
- Un motif est obligatoire pour suspendre, réactiver, changer un abonnement ou une offre, retirer une double authentification, et pour toute décision de Caba Market sauf un accord.
- Un compte `SuperAdmin` ne peut être ni suspendu ni modifié depuis l'application, même par un autre `SuperAdmin`.
- Le journal de la plateforme ne s'efface pas et ne se modifie pas : la base le refuse, pas seulement l'application.
- Suspendre un compte ou un espace ne supprime rien.
- Limite d'une offre modifiée : effet immédiat pour tous les abonnés. Prix modifié : seulement les prochains abonnements.
- « Reçu ce mois-ci » vient des paiements acceptés. Le montant « attendu » additionne les abonnements actifs (un abonnement annuel compte pour un douzième).

## Session et limites de sécurité

- **Session** : gardée dans un cookie que le code de la page ne peut pas lire. Sans « Se souvenir de moi », elle s'arrête avec le navigateur.
- **Double contrôle entre entreprises** : l'application filtre chaque lecture par espace, et PostgreSQL refuse de son côté les lignes des autres espaces. La table des comptes n'a que le premier contrôle, car une même personne peut appartenir à plusieurs espaces.
- **120 demandes par minute et par personne.** Les spécifications disent 60 ; une saisie rapide les atteignait.
- **Connexion** : 5 essais par minute pour un même compte depuis une même adresse, 20 par minute pour une adresse. Un réseau mobile donne la même adresse à beaucoup de clients : une limite plus basse les bloquerait entre eux.
- Inscription, mot de passe oublié et autres opérations sensibles : 5 par minute et par adresse.

## Pièces jointes

- JPG, PNG, WebP ou PDF, 10 Mo au plus. Le contenu du fichier est vérifié, pas seulement son nom.
- Les fichiers sont hors du site public ; chaque lecture passe par l'API, qui vérifie l'espace et la permission.
