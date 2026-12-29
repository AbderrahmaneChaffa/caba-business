# Caba Business et Caba Market

> Les chiffres et les captures viennent d'une entreprise inventée, *Caba Store Oran — Démonstration*. Aucun client réel n'y figure.

## Le problème

Un commerçant revient d'Istanbul avec trois valises et une douzaine de factures. Il a payé en livres, en euros et en dollars, changés à trois taux différents. S'ajoutent le billet, l'hôtel, le fret et la douane.

À combien lui revient une pièce ? S'il se trompe, il vend à perte sans le savoir.

## Caba Business

Une application web pour les importateurs algériens. Elle suit la marchandise du voyage d'achat jusqu'à la vente et calcule ce que chaque pièce a réellement coûté.

**Exemple fictif : un set de cinq couteaux acheté à Yiwu.**

| Ce qui s'ajoute | Par pièce |
|---|---:|
| Prix payé au fournisseur | 1 162,49 DA |
| Transport et expédition | 304,59 DA |
| Voyage et hébergement | 210,15 DA |
| Douane et taxes | 192,78 DA |
| Assurance | 16,52 DA |
| Emballage et étiquetage | 4,84 DA |
| **Coût de revient** | **1 891,37 DA** |

Les frais représentent 39 % du coût réel. Celui qui ne regarde que la facture du fournisseur croit gagner bien plus qu'il ne gagne.

**Ce qui la distingue**

- **Le taux vraiment payé.** Le commerçant note l'argent changé ; ses achats prennent ce taux, pas le taux officiel.
- **Un coût qui se corrige.** Une facture de douane arrive trois semaines plus tard ? Le coût des pièces encore en stock change, et l'ancien reste consultable.
- **Le bénéfice réel de chaque vente**, au coût des pièces sorties, et non une moyenne.
- **Le crédit**, tel qu'il se pratique : paiements en plusieurs fois, créances par client et par ancienneté.
- **Trois langues** : français, arabe et anglais. Ordinateur, tablette et téléphone.
- **La saisie sans réseau** des achats et des dépenses : ils partent au retour de la connexion.

## Caba Market

La place de marché de ces mêmes commerçants. Un produit déjà en stock se met en vente en ligne sans être ressaisi.

**Pour l'acheteur**

- Il commande sans créer de compte et paie en espèces à la livraison.
- Il voit le tarif et le délai de sa wilaya avant de commander.
- Il suit sa commande par un lien, et peut ouvrir une réclamation.

**Pour le commerçant**

- La commande réserve le stock aussitôt : la même pièce ne se vend pas deux fois.
- Acceptée, elle devient une vente, avec son bénéfice.
- Ses coûts, ses fournisseurs et ses marges ne sortent jamais de son espace.

**Pour la plateforme**

- Chaque boutique et chaque annonce peuvent être vérifiées avant d'être visibles.
- Les réclamations et les signalements se traitent au même endroit.

## La confiance

- Chaque entreprise a son espace. La séparation est contrôlée deux fois : par l'application, puis par la base de données.
- Cinq rôles, du propriétaire à l'employé. Un employé vend sans voir les bénéfices.
- L'administration de la plateforme gère les comptes et les abonnements. Elle ne lit les données d'un commerçant qu'avec son accord, pour une durée limitée.

## Où en est le projet

| | |
|---|---|
| Caba Business | Complet, essayé en local. Pas encore en ligne |
| Caba Market | Complet, **fermé au public** |
| Paiement en ligne | Aucun : espèces à la livraison, virement vérifié à la main pour les abonnements |
| Transporteurs | Aucun branché : le numéro de colis se saisit à la main |
| Assistant qui lit factures et photos | **Bientôt disponible** : développé, pas encore activé |

Il n'y a à ce jour ni client, ni chiffre d'affaires à présenter.

Pour aller plus loin : [les fonctions, écran par écran](FONCTIONNALITES.md), [les scénarios de démonstration](SCENARIOS.md), [les chiffres de l'entreprise fictive](CHIFFRES_FICTIFS.md).
