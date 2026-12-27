# Caba Business : état du projet

**Mis à jour le 27 décembre 2026**, après la correction de la phase 1 (référentiels), qui attend votre validation. La suite est dans la [feuille de route](ROADMAP.md). L'état avant stabilisation est décrit dans les rapports d'audit ci-dessous.

## En bref

**On peut créer un compte, puis gérer ses fournisseurs, ses produits et ses taux de change, et calculer un prix d'achat à la pièce en dinars.** Les voyages, achats, dépenses, stocks et ventes n'existent pas encore : le coût de revient réel et la marge ne sont donc pas calculés.

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 237 réussis, 58 échoués, sur 295 (avant la phase 1 : 144 et 62, sur 206) |
| Tests frontend | 103 réussis sur 103 |
| Parcours dans un navigateur (Edge) | 8 réussis sur 8, sur la version compilée |
| `npm run build` | Réussi (audit : échec) |
| Erreurs TypeScript et ESLint | 0 |
| Migrations | 70, toutes appliquées |

Les 58 échecs backend existaient avant la phase 1. Ils viennent surtout de modules absents, de la double authentification et des invitations ; l'[audit de reprise](docs/audit/AUDIT_REPRISE.md) les classe un par un. Aucune assertion n'a été modifiée pour réduire ce nombre.

## État par domaine

| Domaine | État |
|---|---|
| Page d'accueil, tarifs | Opérationnel |
| Inscription, confirmation d'adresse, connexion, déconnexion, mot de passe oublié | Opérationnel |
| Envoi des e-mails | Opérationnel par SMTP réel ; à confier à un service dédié avant la production |
| Profil, changement de mot de passe, langue | Opérationnel |
| Création et choix d'un espace de travail | Opérationnel |
| Tableau de bord | Opérationnel ; chiffres vides tant que les modules n'existent pas |
| Fournisseurs, produits (conditionnements, variantes), catégories, unités, devises | Opérationnel |
| Taux de change historisés, conversion, prix d'achat à la pièce | Opérationnel ; les taux se saisissent à la main |
| Mise à jour de l'application dans le navigateur | Automatique au changement de page ; jamais pendant une saisie |
| Isolation entre entreprises | Fuite connue corrigée et testée sur les routes existantes ; à retester à chaque nouveau module |
| Membres, rôles, invitations | API partielle, sans écran. **Accepter une invitation échoue** (`WorkspaceInvitation.php:81`) |
| Abonnements | Essai de 14 jours créé à l'inscription ; ni paiement ni changement d'offre |
| Double authentification | Non disponible (paquet absent), reportée |
| Voyages, achats, dépenses, carnet de change, stock, ventes, rentabilité, rapports, voix | Non commencés |
| Docker, développement | Opérationnel |
| Docker, production et CI/CD | Non validé |

## À traiter avant une mise en production

1. Renouveler les secrets déjà exposés (mots de passe PostgreSQL et Redis, `APP_KEY`).
2. Renseigner `FRONTEND_URL` et un service d'envoi d'e-mails adapté au volume (Gmail limite le nombre d'envois par jour).
3. Passer le jeton de session dans un cookie HttpOnly.
4. Rédiger les conditions d'utilisation et la politique de confidentialité.
5. Mettre à jour les dépendances PHP signalées.

## Rapports détaillés

- [Audit de reprise](docs/audit/AUDIT_REPRISE.md)
- [Accéder à la base depuis Windows](docs/ACCES_BASE_DE_DONNEES.md)
- [Captures d'écran](docs/captures/)
- [Structure du projet](docs/audit/PROJECT_STRUCTURE_AUDIT.md)
- [Backend](docs/audit/BACKEND_AUDIT.md)
- [Frontend](docs/audit/FRONTEND_AUDIT.md)
- [Base de données](docs/audit/DATABASE_AUDIT.md)
- [Sécurité](docs/audit/SECURITY_AUDIT.md)
- [Docker et infrastructure](docs/audit/DOCKER_INFRASTRUCTURE_AUDIT.md)
- [Tests](docs/audit/TESTS_AUDIT.md)
- [Dette technique](docs/audit/TECHNICAL_DEBT.md)
- [Plan de stabilisation](docs/audit/RECOVERY_AND_DEVELOPMENT_PLAN.md)
