# 8. Dette technique

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md). Ce document regroupe les causes de fond. Le détail de chaque défaut est dans le rapport indiqué par son identifiant.

## Les cinq causes de fond

| Cause | Symptômes | Réponse |
|---|---|---|
| Code écrit sans être exécuté sur la vraie pile | BE-01, BE-04, BE-06, FE-01, FE-02 | Tests sur PostgreSQL et test de démarrage du frontend |
| Références écrites avant les classes | BE-10, BE-11, 13 commandes et 14 modèles absents | Ne déclarer que ce qui existe |
| Frontend et backend conçus séparément | FE-03, FE-04 | Contrat d'API unique et testé |
| Contrôles qui laissent passer en cas de doute | SEC-01, SEC-02, SEC-05 | Refus par défaut |
| Documentation déclarée terminée sans preuve | STR-09, « healthy » trompeurs | Aucun statut sans commande et résultat |

## À corriger pendant la stabilisation

| ID | Dette | Gravité | Fichiers | Conséquence si on attend | Correction | Dépendances |
|---|---|---|---|---|---|---|
| TD-01 | Deux traits `HasUuid` | High | `app/Concerns`, `app/Models/Concerns` | Erreurs d'UUID dans chaque module | Un seul trait, avec conversion en chaîne | aucune |
| TD-02 | Deux circuits de droits : Spatie et `workspace_members.role_id` | High | `Role.php`, `WorkspaceMember.php`, `AuthServiceProvider.php` | Droits contradictoires | Une seule source : le rôle du membre dans l'espace, lu par un service unique | TD-01 |
| TD-03 | Vérifications d'accès recopiées dans chaque contrôleur | High | `app/Http/Controllers/Api/` | Oublis, comme SEC-01 | Policies et middleware uniques | TD-02 |
| TD-04 | Codes uniques globaux et types faux | High | migrations | Migration de données plus coûteuse ensuite | Migrations correctives maintenant | accord |
| TD-05 | Formats d'erreur différents selon les contrôleurs | Medium | contrôleurs, `Handler.php` | Frontend plus complexe | Un seul format | FE-04 |

## À traiter plus tard

| ID | Dette | Gravité | Fichiers | Conséquence si on attend | Correction | Dépendances |
|---|---|---|---|---|---|---|
| TD-06 | Squelette Laravel 10 sous Laravel 13 | Low | `Kernel.php`, `Handler.php` | Aucune à court terme, il fonctionne | **Ne pas migrer maintenant** | tests verts |
| TD-07 | Dossiers d'architecture vides | Low | `app/Modules`, etc. | Confusion | Choisir une organisation avec le premier module | aucune |
| TD-08 | Paquets installés mais inutilisés ou non configurés | Low | `composer.json`, `package.json` | Surface d'attaque, installation lente | Trier une fois les modules connus | tests verts |
| TD-09 | FormRequests non branchées | Low | `app/Http/Requests` | Validation dupliquée | Brancher à chaque contrôleur touché | aucune |

## Refonte complète : non recommandée

Le schéma, les seeders, l'authentification et la structure React sont réutilisables. Les pannes viennent d'un nombre limité de causes bien localisées. Repartir de zéro ferait perdre ce socle sans supprimer le vrai travail restant, qui est l'écriture des modules métier.
