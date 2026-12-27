# 1. Audit de la structure du projet

Audit du 27 décembre 2026, commit `dff4024a` et fichiers non commités. Aucun fichier du projet n'a été modifié, à part les rapports de ce dossier et `PROJECT_STATUS.md`.

## Conventions communes aux 9 rapports

**Preuve**

- **[E]** : constaté par exécution (test, requête HTTP, commande).
- **[L]** : constaté par lecture du code, non exécuté.

**Gravité**

| Niveau | Sens |
|---|---|
| Critical | Fuite de données, perte de travail, ou application inutilisable |
| High | Fonction principale cassée, ou risque sérieux |
| Medium | Défaut contournable ou limité |
| Low | Propreté, confort |

**État d'une fonction** : implémentée et testée, implémentée non testée, partiellement implémentée, absente, placeholder, défaut confirmé.

**Environnement d'exécution.** Tout ce qui écrit a tourné dans un bac à sable jetable : une copie du code, un PostgreSQL 16 et un Redis neufs. La base, les volumes et les conteneurs du projet n'ont reçu que des lectures.

## Ce qui existe

| Élément | Annoncé | Constaté |
|---|---|---|
| Migrations | 55 | **63** |
| Tables | 50+ | **61** |
| Seeders | 11 | 11, plus `DatabaseSeeder` |
| Rôles | 5 | 5 |
| Permissions | 69 à 72 | 69 dans le seeder, **0 dans la base réelle** |
| Plans | 4 | 4 dans le seeder, **0 dans la base réelle** |
| Endpoints API | 100+ | **53 routes enregistrées**, aucune route métier |
| Services Docker | 7 | 7 |
| Contrôleurs API | non précisé | 6 : Auth, User, Workspace, Member, Role, Invitation |
| Modèles | non précisé | 26, et 14 autres référencés mais absents |
| Documents d'architecture | 10 | **0** : aucun n'est dans le dépôt |
| `docker-compose.staging.yml` | oui | **absent** |

## Organisation

```
backend/    Laravel 13.46, squelette hérité de Laravel 10 (Kernel, Handler, RouteServiceProvider)
frontend/   React 18, Vite 5, TypeScript strict
docker/     images php, node, nginx, postgres
scripts/    dev.ps1, deploy.ps1
.github/    un workflow CI/CD
```

Dossiers annoncés comme architecture modulaire mais **vides** : `app/Modules`, `Services`, `Contracts`, `DTO`, `Policies`, `Rules`, `Traits`, `Http/Resources`.

## Défauts

### STR-01 : le travail réel n'est pas sauvegardé (Critical) [E]
- **Description** : le dépôt a un seul commit et aucun dépôt distant. 170 fichiers ne sont pas suivis, dont tous les contrôleurs, modèles, factories, tests, `config/auth.php` et `frontend/src/modules`.
- **Fichiers** : `backend/app/Http/Controllers/`, `backend/app/Models/`, `backend/tests/`, `frontend/src/modules/`
- **Conséquence** : une suppression ou une panne de disque fait perdre l'essentiel du code, sans retour possible.
- **Correction** : faire un commit de référence, puis pousser vers un dépôt distant privé.
- **Dépendances** : traiter STR-02 avant le premier envoi distant.

### STR-02 : `.env` et `backend/.env` sont suivis par Git (High) [E]
- **Description** : les deux fichiers sont dans le commit. L'`APP_KEY` commitée est celle utilisée aujourd'hui. Les mots de passe DB et Redis et la clé NVIDIA ont la forme de valeurs d'exemple.
- **Fichiers** : `.env`, `backend/.env`
- **Conséquence** : tout envoi du dépôt publierait la clé de chiffrement. Sans dépôt distant, rien n'indique une fuite à ce jour.
- **Correction** : retirer ces fichiers du suivi, régénérer `APP_KEY`, et repartir d'un historique sans secret avant le premier envoi.
- **Dépendances** : aucune. Bloque STR-01 pour la partie distante.

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| STR-03 | Medium | 16 946 des 17 133 fichiers suivis sont dans `vendor` [E] | `backend/vendor/` | Dépôt lourd (160 Mo), diffs illisibles | Retirer du suivi, garder `composer.lock` | STR-01 |
| STR-04 | Medium | Journaux suivis ; `laravel.log` pèse 21,9 Mo [E] | `backend/storage/logs/` | Bruit, données techniques dans l'historique | Retirer du suivi | STR-01 |
| STR-05 | Medium | Branche `master`, alors que la CI n'écoute que `main` et `develop` [E] | `.github/workflows/ci.yml:5-7` | La CI ne se déclenche jamais | Renommer la branche en `main` | STR-01 |
| STR-06 | Low | Scripts de débogage à la racine et dans `backend/` | `check_role.php`, `test_role*.php`, `test_curl.php`, `test_post.php`, `test*.json`, `generate_key.php` | Confusion | Supprimer après accord | STR-01 |
| STR-07 | Medium | Deux traits `HasUuid` différents ; les modèles utilisent celui qui ne convertit pas en chaîne [E] | `app/Concerns/HasUuid.php`, `app/Models/Concerns/HasUuid.php` | Cause de BE-06 | Garder un seul trait | BE-06 |
| STR-08 | Low | Fichiers générés suivis ; `vite.config.js` double `vite.config.ts` | `frontend/*.tsbuildinfo`, `frontend/vite.config.js` | Risque de lire la mauvaise configuration | Retirer du suivi | STR-01 |
| STR-09 | Medium | La documentation annonce des éléments absents : 10 documents, compose de staging, PHPStan et Rector configurés | `CHANGELOG.md`, `ROADMAP.md`, `LOCAL_SETUP.md` | Décisions prises sur une base fausse | Corriger après stabilisation | aucune |
| STR-10 | Medium | Le guide local propose `migrate:fresh --seed` et `down -v` parmi les commandes courantes | `LOCAL_SETUP.md:176,284` | Perte de données par simple copier-coller | Ajouter un avertissement explicite | aucune |
