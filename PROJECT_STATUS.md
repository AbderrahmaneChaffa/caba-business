# Caba Business : état du projet

**Mis à jour le 28 décembre 2026**, après la phase 13 (hors connexion et notifications). La phase 1 est validée. La suite est dans la [feuille de route](ROADMAP.md). L'état avant stabilisation est décrit dans les rapports d'audit ci-dessous.

## En bref

**On peut préparer un voyage, savoir ce que ses devises ont réellement coûté, commander chez ses fournisseurs, répartir ses frais, connaître le coût de revient exact de chaque pièce, suivre son stock dépôt par dépôt, vendre à crédit ou au comptant, voir le bénéfice réel de chaque vente, facturer en PDF, suivre ce que doit chaque client, fixer ses prix à partir du coût réel, comparer ses voyages, lire ses résultats en détail et les emporter en Excel ou en PDF. Un assistant prépare la saisie à partir d'une phrase ou d'une photo, dès qu'une clé NVIDIA est en place. On peut le faire à plusieurs, chacun avec ses droits. La plateforme a son propre espace d'administration, séparé de ceux des commerçants. Chaque commerçant choisit son offre et la paie par virement, que l'administration vérifie. Achats et dépenses se saisissent aussi sans réseau, et chacun est prévenu de ce qui l'attend.** Reste à venir : la mise en production (phase 14).

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 652 réussis, 14 échoués, sur 666 (avant la phase 1 : 144 et 62, sur 206) |
| Tests frontend | 345 réussis sur 345 |
| Parcours dans un navigateur (Edge) | 38 réussis sur 38, sur la version compilée, dont un par rôle |
| `npm run build` | Réussi (audit : échec) |
| Erreurs TypeScript et ESLint | 0 |
| Migrations | 86, toutes appliquées |

Les 14 échecs backend existaient avant la phase 1, et la phase 12 en a fait passer 14 autres. Aucun ne signale un défaut de l'application :
- 7 appellent des adresses qui n'existent pas ou envoient une saisie incomplète (offre gratuite, limites de voyages, tableau de bord du comptable) ; les mêmes règles sont vérifiées par les tests de la phase 12 ;
- 2 attendent un compteur d'utilisation enregistré à part, que l'application remplace par un comptage direct ;
- 1 refuse au manager de consulter l'abonnement, alors que son rôle le permet ;
- 1 crée une vente hors de tout espace, ce que l'application interdit ;
- 2 attendent que la liste des espaces elle-même soit filtrée ; l'appartenance est vérifiée à chaque requête, et testée ailleurs ;
- 1 demande un export dont l'offre gratuite dispose, selon votre décision.

Ils seront alignés un par un en phase 14, sans affaiblir ce qu'ils vérifient.

Les anciens tests des invitations et de la double authentification passent désormais. Cinq fichiers d'anciens tests ont été corrigés, sans changer ce qu'ils exigent :
- un abonnement a été ajouté à leurs données de départ, car l'application n'ouvre jamais un espace sans abonnement ;
- dans `InvitationTest`, les vérifications impossibles à exécuter (fonctions qui n'existent pas, mauvaise façon d'observer l'e-mail) sont remplacées par leur équivalent ;
- dans `TwoFactorTest`, la désactivation utilise la route prévue par les spécifications, et les codes sont calculés par le service de l'application au lieu d'un paquet absent.

## État par domaine

| Domaine | État |
|---|---|
| Page d'accueil, tarifs | Opérationnel |
| Inscription, confirmation d'adresse, connexion, déconnexion, mot de passe oublié | Opérationnel |
| Envoi des e-mails | Opérationnel par SMTP réel ; à confier à un service dédié avant la production |
| Profil, changement de mot de passe, langue | Opérationnel |
| Création et choix d'un espace de travail | Opérationnel |
| Tableau de bord | Opérationnel : totaux qui s'ouvrent sur leur détail, évolution, meilleures ventes, voyages en cours |
| Fournisseurs, produits (conditionnements, variantes), catégories, unités, devises | Opérationnel |
| Taux de change historisés, conversion, prix d'achat à la pièce | Opérationnel ; les taux se saisissent à la main |
| Voyages, budget, carnet de change, pièces jointes | Opérationnel |
| Achats, remises, paiements partiels, réception en plusieurs fois | Opérationnel ; retour au fournisseur non géré |
| Dépenses, approbation, répartition entre les produits | Opérationnel |
| Coût de revient par pièce, par achat et par voyage, avec ses versions | Opérationnel |
| Stock : dépôts, lots, transferts, corrections, valeur, alertes | Opérationnel |
| Clients, ventes, paiements, crédit, retours | Opérationnel |
| Bénéfice de chaque vente, au coût réel des lots sortis | Opérationnel |
| Factures, avoirs, devis et bons de livraison en PDF (français, arabe, anglais) | Opérationnel ; mentions légales et taxe à faire confirmer par un comptable |
| Créances par client et par ancienneté | Opérationnel |
| Prix conseillés et prix décidés, par unité et par variante | Opérationnel |
| Rentabilité par mois, par voyage et par produit | Opérationnel |
| Assistant : phrases, dictée, photos et PDF, questions | Développé et testé avec un service simulé ; **clé NVIDIA à fournir**, lecture réelle à vérifier |
| Achats et dépenses sans connexion, envoi unique, conflits | Opérationnel ; les saisies partent quand l'application est ouverte |
| Notifications, résumé quotidien par e-mail, relance d'un client | Opérationnel ; rien n'est envoyé aux clients sans le commerçant |
| Mise à jour de l'application dans le navigateur | Automatique au changement de page ; jamais pendant une saisie |
| Isolation entre entreprises | Fuite connue corrigée et testée sur les routes existantes ; à retester à chaque nouveau module |
| Équipe : invitations, rôles, journal, paramètres de l'espace | Opérationnel |
| Abonnements : offres, paiement par virement, changement d'offre, lecture seule à l'échéance, rappels par e-mail | Opérationnel ; **coordonnées bancaires à saisir dans Administration > Réglages**, sans quoi personne ne peut payer |
| Double authentification | Opérationnel ; obligatoire pour un `SuperAdmin`, au choix pour les autres |
| Administration de la plateforme (`SuperAdmin`), paiements à vérifier, revenus encaissés | Opérationnel |
| Rapports, exports Excel et PDF, récupération de toutes ses données | Opérationnel |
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
