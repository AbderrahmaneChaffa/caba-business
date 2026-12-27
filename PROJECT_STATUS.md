# Caba Business : état du projet

**Mis à jour le 27 décembre 2026**, après audit complet. L'ancienne version, qui annonçait la phase 2 terminée, reste consultable : `git show dff4024a:PROJECT_STATUS.md`.

## En bref

**L'application n'est pas utilisable aujourd'hui.** Aucun écran ne s'affiche, un nouveau compte est bloqué, et l'isolation entre entreprises n'est pas assurée. Le socle est récupérable sans tout réécrire. Aucun module métier n'est commencé.

**Phase en cours** : audit terminé, en attente de validation. La stabilisation n'a pas démarré.

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 42 réussis, 103 échoués, sur 145 |
| Tests frontend | 0 |
| Build frontend | Échec |
| Erreurs TypeScript | 81 |
| Migrations | 63, toutes valides sur PostgreSQL 16 vide |
| Routes API | 53, aucune métier |
| Base réelle | 5 rôles ; 0 permission, devise, plan, utilisateur |
| Fichiers non sauvegardés dans Git | 170, dont tous les contrôleurs et modèles |

## État par domaine

| Domaine | État |
|---|---|
| Connexion, déconnexion, mot de passe oublié (API) | Implémentée et testée |
| Schéma de base de données | Implémenté, corrections nécessaires |
| Inscription, espaces de travail | Partiellement implémentée |
| Profil, membres, invitations, 2FA | Défaut confirmé |
| Rôles et permissions | Défaut confirmé |
| Isolation entre entreprises | Défaut confirmé, fuite reproduite |
| Interface React | Défaut confirmé, page blanche |
| Abonnements | Partiellement implémentée (tables et modèles) |
| 16 modules de l'interface | Placeholder |
| Voyages, achats, dépenses, stock, ventes, coût de revient (API) | Absente |
| IA vocale, OCR, rapports | Absente |
| Docker, développement | Partiellement implémentée, planificateur en panne |
| Docker, production et CI/CD | Défaut confirmé par lecture, non construite |

## Priorités

1. Sauvegarder le travail dans Git, sans les secrets.
2. Tests fiables sur PostgreSQL.
3. Isolation entre entreprises.
4. Rôles et permissions.
5. Comptes et équipe.
6. Interface qui démarre et se connecte.
7. Corrections du schéma, puis modules métier.

## Rapports détaillés

- [Structure du projet](docs/audit/PROJECT_STRUCTURE_AUDIT.md)
- [Backend](docs/audit/BACKEND_AUDIT.md)
- [Frontend](docs/audit/FRONTEND_AUDIT.md)
- [Base de données](docs/audit/DATABASE_AUDIT.md)
- [Sécurité](docs/audit/SECURITY_AUDIT.md)
- [Docker et infrastructure](docs/audit/DOCKER_INFRASTRUCTURE_AUDIT.md)
- [Tests](docs/audit/TESTS_AUDIT.md)
- [Dette technique](docs/audit/TECHNICAL_DEBT.md)
- [Plan de stabilisation](docs/audit/RECOVERY_AND_DEVELOPMENT_PLAN.md)
