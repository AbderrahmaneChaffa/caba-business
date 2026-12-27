# 7. Audit des tests

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Conclusion.** Sur 145 tests backend, **42 passent et 103 échouent**. Le frontend n'a aucun test. Certains tests qui passent donnent une fausse assurance, et 7 tests RBAC changent de résultat sans changement de code.

## Résultats [E]

Exécution dans le bac à sable : SQLite, Redis jetable.

| Domaine | Réussis | Échoués |
|---|---|---|
| Authentification | 17 | 0 |
| Double authentification | 0 | 6 |
| Invitations | 2 | 25 |
| Rôles et permissions | 12 | 28 |
| Abonnements | 0 | 29 |
| Isolation entre espaces | 11 | 15 |
| **Total** | **42** | **103** |

Une première exécution sans Redis donnait 38 réussites et 107 échecs.

## Pourquoi les tests échouent

| Cause | Nature |
|---|---|
| Factories absentes : Subscription (29 tests), WorkspaceInvitation (19), Role (3) | Tests incomplets |
| Routes métier désactivées (environ 11 tests) | Fonction absente |
| Lecture d'un espace étranger acceptée | **Défaut réel** : SEC-01 |
| Ajout de membre, invitation, 2FA | **Défaut réel** : BE-05, BE-08 |
| Données de test sans clés obligatoires, 2FA sans espace fourni | Tests à corriger |

## Défauts

### TST-01 : les tests ne tournent pas sur la base utilisée en production (High) [E]
- **Description** : les tests utilisent SQLite, l'application PostgreSQL. L'inscription, les rôles et les abonnements ont des erreurs que SQLite ne montre pas.
- **Fichiers** : `tests/TestCase.php:16`, `tests/Pest.php:4-9`, `phpunit.xml`
- **Conséquence** : des tests verts sur du code qui échoue en réel.
- **Correction** : base PostgreSQL dédiée aux tests, avec un nom distinct et un refus de démarrer sur toute autre base.
- **Dépendances** : aucune. C'est la première étape technique.

### TST-02 : les tests RBAC vérifient un autre chemin que l'application (High) [E]
- **Description** : les tests écrivent les droits dans `model_has_permissions`, alors que le seeder réel remplit `role_has_permissions`.
- **Fichier** : `tests/Pest.php:135-185`
- **Conséquence** : même entièrement verts, ils ne prouveraient rien sur l'application.
- **Correction** : utiliser les vrais seeders dans les tests.
- **Dépendances** : BE-01.

### TST-03 : résultats instables (High) [E]
- **Description** : trois exécutions identiques donnent 11, 12 et 12 réussites, et 7 tests changent d'état. « Un manager ne peut pas gérer les rôles » échoue une fois sur trois.
- **Cause** : UUID convertis en entiers, donc collisions aléatoires (BE-01).
- **Fichier** : `tests/Feature/RBAC/RBACTest.php`
- **Conséquence** : une réussite ne veut rien dire.
- **Correction** : corriger BE-01, puis exiger 5 exécutions identiques.
- **Dépendances** : BE-01.

### TST-04 : protection fragile de la base réelle (High) [L]
- **Description** : seul `TestCase.php` empêche les tests d'effacer la base réelle. `phpunit.xml` n'impose rien (`force` absent) et utilise l'ancien nom `QUEUE_DRIVER`, donc les jobs partent dans le Redis du projet.
- **Fichiers** : `phpunit.xml`, `tests/TestCase.php`, `scripts/dev.ps1:209`
- **Conséquence** : une modification de ce fichier suffirait à vider la base.
- **Correction** : `force="true"`, `QUEUE_CONNECTION=sync`, contrôle du nom de base.
- **Dépendances** : TST-01. **En attendant, ne pas lancer `dev.ps1 test` sur le projet.**

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| TST-05 | High | Aucun test frontend ni de bout en bout [E] | `frontend/src` | La page blanche est passée inaperçue | Un test de démarrage et un parcours complet | FE-01, FE-02 |
| TST-06 | High | Aucun test financier [E] | absent | Calculs non garantis | Écrire les cas avant le moteur | moteur financier |
| TST-07 | Medium | Des tests verts masquent des pannes : l'envoi d'e-mail est simulé, et le renvoi est testé en étant déjà connecté [E] | `AuthenticationTest.php` | BE-06 et BE-13 non détectés | Ajouter des tests sans simulation | BE-06 |

## Règle retenue

Les assertions actuelles ne seront pas assouplies pour obtenir du vert. Un test ne sera modifié que si l'attendu est faux, avec justification écrite.
