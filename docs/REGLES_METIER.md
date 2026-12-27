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

## Pièces jointes

- JPG, PNG, WebP ou PDF, 10 Mo au plus. Le contenu du fichier est vérifié, pas seulement son nom.
- Les fichiers sont hors du site public ; chaque lecture passe par l'API, qui vérifie l'espace et la permission.
