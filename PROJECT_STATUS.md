# Caba Business : état du projet

**Mis à jour le 27 décembre 2026**, après la livraison de la première version utilisable. L'état avant stabilisation est décrit dans les rapports d'audit ci-dessous.

## En bref

**On peut créer un compte, confirmer son adresse, se connecter et ouvrir son tableau de bord.** Aucun module métier n'est commencé : le tableau de bord affiche donc des états vides.

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 144 réussis, 62 échoués, sur 206 (audit : 42 sur 145) |
| Tests frontend | 55 réussis sur 55 (audit : 0) |
| Parcours dans un navigateur (Edge) | 5 réussis sur 5, en développement et en production |
| `npm run build` | Réussi (audit : échec) |
| Erreurs TypeScript et ESLint | 0 |
| Migrations | 64, toutes appliquées |

Les 62 échecs backend viennent des modules métier absents, de la double authentification, de l'acceptation des invitations et de deux tests contradictoires sur le filtrage par espace. Aucune assertion n'a été modifiée pour réduire ce nombre.

## État par domaine

| Domaine | État |
|---|---|
| Page d'accueil, tarifs | Opérationnel |
| Inscription, confirmation d'adresse, connexion, déconnexion, mot de passe oublié | Opérationnel |
| Envoi des e-mails | Opérationnel par SMTP réel ; à confier à un service dédié avant la production |
| Profil, changement de mot de passe, langue | Opérationnel |
| Création et choix d'un espace de travail | Opérationnel |
| Tableau de bord | Opérationnel ; chiffres vides tant que les modules n'existent pas |
| Isolation entre entreprises | Fuite connue corrigée et testée sur les routes existantes ; à retester à chaque nouveau module |
| Membres, rôles, invitations | API partielle, sans écran. **Accepter une invitation échoue** (`WorkspaceInvitation.php:81`) |
| Abonnements | Essai de 14 jours créé à l'inscription ; ni paiement ni changement d'offre |
| Double authentification | Non disponible (paquet absent), reportée |
| Voyages, achats, dépenses, change, stock, ventes, rentabilité, rapports, voix | Non commencés |
| Docker, développement | Opérationnel |
| Docker, production et CI/CD | Non validé |

## À traiter avant une mise en production

1. Renouveler les secrets déjà exposés (mots de passe PostgreSQL et Redis, `APP_KEY`).
2. Renseigner `FRONTEND_URL` et un service d'envoi d'e-mails adapté au volume (Gmail limite le nombre d'envois par jour).
3. Passer le jeton de session dans un cookie HttpOnly.
4. Rédiger les conditions d'utilisation et la politique de confidentialité.
5. Mettre à jour les dépendances PHP signalées.

## Rapports détaillés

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
