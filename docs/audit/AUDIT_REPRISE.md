# Audit de reprise

**27 décembre 2026.** Photographie du projet avant la reprise du développement métier. La suite est dans [ROADMAP.md](../../ROADMAP.md).

Méthode : lecture des 13 documents de spécification, du code, des 64 migrations et des tests ; suite de tests relancée sur PostgreSQL et Redis isolés. Un module n'est dit « opérationnel » que si une personne peut l'utiliser dans le navigateur et que des tests le prouvent.

## Conclusion

- **Le socle est réel** : comptes, e-mails, espaces de travail, rôles, isolation des routes existantes, interface en trois langues.
- **Le métier n'existe pas encore.** Les tables sont créées et certains modèles sont écrits, mais aucun module n'a d'API, de service de calcul ni d'écran.
- **Aucun blocage critique** n'empêche de commencer. Sept défauts de structure doivent être corrigés en chemin (voir plus bas), dont quatre dans la phase 1.

## État par module

« Tables » signifie que la migration existe, rien de plus.

| Module | Tables | Modèles | API | Écran | Tests | État réel |
|---|---|---|---|---|---|---|
| Comptes, e-mails, sessions | Oui | Oui | Oui | Oui | 50 sur 55 | **Opérationnel** ; double authentification absente |
| Espaces de travail | Oui | Oui | Oui | Oui | Oui | **Opérationnel** ; pas d'écran de paramètres |
| Membres, rôles, invitations | Oui | Oui | Partielle | Non | Partiels | **Partiel** ; l'e-mail d'invitation part, mais aucune route ne permet de l'accepter |
| Tableau de bord | - | - | Oui | Oui | Oui | **Opérationnel**, vide faute de données |
| Devises, taux de change | Oui | Oui | Non | Non | Non | À faire |
| Unités, conversions | Oui | Partiels | Non | Non | Non | À faire ; conversions livrées fausses |
| Catégories | Dépenses seulement | Partiels | Non | Non | Non | À faire ; pas de table pour les produits |
| Fournisseurs | Oui | Partiels | Non | Non | Non | À faire |
| Produits, variantes | Oui | Partiels | Non | Non | Non | À faire |
| Voyages | Oui | Oui | Non | Non | Non | À faire |
| Achats | Oui | Partiels | Non | Non | Non | À faire |
| Dépenses, répartition | Oui | Partiels | Non | Non | Non | À faire ; pas de distinction estimé / réel |
| Coût de revient, rentabilité | Oui | Non | Non | Non | Non | À faire ; seul un calculateur de démonstration existe sur la page d'accueil |
| Stock | Oui | Partiels | Non | Non | Non | À faire ; ajustements et transferts sans lignes |
| Clients, ventes, factures | Oui | Partiels | Non | Non | Non | À faire ; pas de table pour les retours |
| IA, voix, OCR | Oui | Non | Non | Non | Non | À faire ; aucun fournisseur relié |
| Rapports, exports | - | - | Non | Non | Non | À faire |
| Abonnements | Oui | Oui | Lecture des offres | Tarifs publics | 8 sur 29 | **Partiel** : essai créé à l'inscription, rien d'autre |
| PWA | - | - | - | Installation | Non | **Partiel** : installable, aucune saisie hors ligne |
| Production, CI | - | - | - | - | - | Fichiers présents, jamais validés |

## Les 14 phases demandées

| # | Phase | État | Ce qui existe |
|---|---|---|---|
| 1 | Référentiels | Partielle | Tables, 7 devises, 15 unités, 12 catégories de dépenses |
| 2 | Voyages | Restante | Table et modèle |
| 3 | Achats | Restante | Tables, modèle d'en-tête |
| 4 | Dépenses et répartition | Restante | Tables, modèle d'en-tête |
| 5 | Coût de revient réel | Restante | Règles écrites, table |
| 6 | Stocks | Restante | Tables |
| 7 | Clients et ventes | Restante | Tables, modèles d'en-tête |
| 8 | Factures et paiements | Restante | Tables |
| 9 | Rentabilité et prix | Restante | Règles écrites, tables |
| 10 | IA, voix, OCR | Restante | Conception écrite, tables |
| 11 | Rapports et exports | Restante | Bibliothèques PDF et Excel installées |
| 12 | Abonnements et paiements | Partielle | Offres, essai de 14 jours |
| 13 | PWA et notifications | Partielle | Application installable, e-mails |
| 14 | Sécurité, performances, production | Partielle | Isolation testée sur le socle, Docker de développement |

Aucune des 14 phases n'est terminée. Le socle qui les précède l'est.

## Défauts techniques à corriger en chemin

| ID | Gravité | Constat | Traité en |
|---|---|---|---|
| R-01 | Élevée | Les codes et codes-barres sont uniques pour **toute la plateforme**. Un client ne peut pas utiliser `SUP-001` si un autre l'a déjà, et l'apprend par le message d'erreur. 11 tables, plus les numéros de facture. | Phase 1 |
| R-02 | Élevée | Le filtre automatique par espace n'est branché sur **aucun modèle**, et il ne filtre rien quand l'espace est inconnu (tâche en file d'attente, par exemple). | Phase 1, puis chaque module |
| R-03 | Élevée | « 1 carton = 40 pièces » dépend du produit, mais la base ne connaît qu'une conversion générale, livrée à **24 pièces par carton**. | Phase 1 |
| R-04 | Élevée | Un seul taux par jour et par type ; le taux appliqué n'est pas recopié sur les opérations. Un coût passé pourrait changer. | Phase 1 (taux), puis 3, 4 et 7 (opérations) |
| R-05 | Moyenne | Le journal d'audit a une table mais rien n'y écrit. | Phase 1 (base), puis chaque module |
| R-06 | Moyenne | Les contrôles d'abonnement appellent des classes qui n'existent pas. Les brancher ferait tomber l'API. | Limite de produits en phase 1, reste en phase 12 |
| R-07 | Moyenne | 14 modèles sont cités par d'autres mais n'existent pas. | Avec leur module |

## Classement des 62 tests en échec

206 tests : 144 réussis, 62 échoués. **Aucune régression, aucun problème d'environnement.**

*Après la phase 1 : 286 tests, 228 réussis, 58 échoués. Quatre des tests ci-dessous passent désormais (fournisseurs, produits, limite de produits, journal des rôles). Aucun nouvel échec.*

| Catégorie | Nombre | Détail |
|---|---|---|
| Fonctionnalité non développée | 48 | 21 RBAC (routes métier absentes, journal d'audit), 21 abonnements, 5 double authentification, 1 inscription par invitation |
| Bug réel | 4 | Invitations : membre inséré sans identifiant (`WorkspaceInvitation.php:81`, 3 tests) ; doublon refusé seulement si la personne a déjà un compte (`InvitationController.php:70`) |
| Test obsolète ou contradictoire | 9 | 6 tests d'invitation (méthodes inexistantes, e-mail attendu sous une autre forme) et 3 tests d'isolation, dont deux exigent des résultats opposés |
| Test incomplet | 1 | Achat créé sans fournisseur, pourtant obligatoire |

## Points des spécifications à trancher

Ces documents se contredisent. En attendant votre décision, la colonne de droite s'applique.

| # | Sujet | Contradiction | Appliqué |
|---|---|---|---|
| 1 | Limites des offres | Documents : 30 produits et 1 voyage (Free), 200 et 5 (Starter). Base et page Tarifs : 50 et 3, 500 et 20. | Valeurs de la base, déjà publiées sur la page d'accueil |
| 2 | Rôles | Documents : `viewer` (lecture seule), et `staff` crée fournisseurs et produits. Base : `accountant` au lieu de `viewer`, et `staff` les consulte seulement. | Rôles de la base. **Décidé le 27 décembre 2026** : `staff` crée et gère fournisseurs et produits |
| 3 | Arrondi du prix conseillé | Règles financières : toujours vers le haut (522,32 donne 550). Exemple de l'API : 500. | Règles financières, qui font autorité |
| 4 | Remises sur achat | La remise est déduite de la ligne, puis une seconde fois du total. | À corriger en phase 3 : une seule déduction |
| 5 | Répartition « égale » et « par quantité » | Les deux formules donnent le même résultat. | À fusionner en phase 4 |
| 6 | Quantités | « Nombres entiers uniquement », mais kilogrammes et litres demandés. | Entiers pour ce qui se compte, décimales pour ce qui se pèse ou se mesure |
| 7 | Devises | AED demandée, absente. SAR présente, non demandée. | Les deux |

## Risques

| Risque | Conséquence | Réponse |
|---|---|---|
| Les 13 documents de spécification sont **hors du dépôt Git** | Perdus en cas de panne du disque | Décision à prendre : le dépôt GitHub est public |
| Fuite entre entreprises à l'ajout d'un module | Critique | Test d'isolation obligatoire sur chaque route, filtre qui échoue s'il ne connaît pas l'espace |
| Erreur de calcul | Prix de vente faux | Calcul décimal exact côté Laravel, scénario de référence testé à chaque phase |
| Reconnaissance vocale du dialecte algérien | Fonction décevante | Essais sur de vrais enregistrements avant de l'annoncer |
| Paiement en ligne CIB / Edahabia | Dépend d'un contrat bancaire | Virement avec justificatif au lancement |
| Secrets anciens non renouvelés | Accès non autorisé | Avant toute mise en ligne |
