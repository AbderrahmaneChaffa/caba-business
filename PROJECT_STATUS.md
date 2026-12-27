# Caba Business : état du projet

**Mis à jour le 27 décembre 2026**, après la phase 4 (dépenses). La phase 1 est validée. La suite est dans la [feuille de route](ROADMAP.md). L'état avant stabilisation est décrit dans les rapports d'audit ci-dessous.

## En bref

**On peut préparer un voyage, savoir ce que ses devises ont réellement coûté, commander chez ses fournisseurs, puis répartir ses frais entre les produits.** Le coût de revient complet, le stock et les ventes n'existent pas encore : aucune marge n'est donc calculée.

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 358 réussis, 49 échoués, sur 407 (avant la phase 1 : 144 et 62, sur 206) |
| Tests frontend | 143 réussis sur 143 |
| Parcours dans un navigateur (Edge) | 19 réussis sur 19, sur la version compilée, dont un par rôle |
| `npm run build` | Réussi (audit : échec) |
| Erreurs TypeScript et ESLint | 0 |
| Migrations | 75, toutes appliquées |

Les 49 échecs backend existaient avant la phase 1. Ils viennent surtout de modules absents, de la double authentification et des invitations ; l'[audit de reprise](docs/audit/AUDIT_REPRISE.md) les classe un par un. Aucune assertion n'a été modifiée pour réduire ce nombre.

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
| Voyages, budget, carnet de change, pièces jointes | Opérationnel |
| Achats, remises, paiements partiels, réception | Opérationnel ; réception partielle prévue avec le stock |
| Dépenses, approbation, répartition entre les produits | Opérationnel |
| Mise à jour de l'application dans le navigateur | Automatique au changement de page ; jamais pendant une saisie |
| Isolation entre entreprises | Fuite connue corrigée et testée sur les routes existantes ; à retester à chaque nouveau module |
| Membres, rôles, invitations | API partielle, sans écran. **Accepter une invitation échoue** (`WorkspaceInvitation.php:81`) |
| Abonnements | Essai de 14 jours créé à l'inscription ; ni paiement ni changement d'offre |
| Double authentification | Non disponible (paquet absent), reportée |
| Stock, ventes, rentabilité, rapports, voix | Non commencés |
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
- [Règles de calcul et de gestion](docs/REGLES_METIER.md)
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
