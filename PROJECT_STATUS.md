# Caba Business : état du projet

**Mis à jour le 29 décembre 2026**, version 1.3.0 : une entreprise de démonstration, un dossier de présentation et tout ce qu'il faut pour préparer un serveur. **Rien n'est en ligne**, et Caba Market reste fermé au public tant que vous ne l'ouvrez pas. Les versions précédentes sont terminées : 1.0.0 (14 phases), 1.1.0 (listes et calendriers) et 1.2.0 (Caba Market). Le détail de chaque phase est dans la [feuille de route](ROADMAP.md). L'état avant stabilisation est décrit dans les rapports d'audit ci-dessous.

## En bref

**On peut préparer un voyage, savoir ce que ses devises ont réellement coûté, commander chez ses fournisseurs, répartir ses frais, connaître le coût de revient exact de chaque pièce, suivre son stock dépôt par dépôt, vendre à crédit ou au comptant, voir le bénéfice réel de chaque vente, facturer en PDF, suivre ce que doit chaque client, fixer ses prix à partir du coût réel, comparer ses voyages, lire ses résultats en détail et les emporter en Excel ou en PDF. Un assistant, annoncé « Bientôt disponible », préparera la saisie à partir d'une phrase ou d'une photo quand une clé NVIDIA sera en place. On peut le faire à plusieurs, chacun avec ses droits. La plateforme a son propre espace d'administration, séparé de ceux des commerçants. Chaque commerçant choisit son offre et la paie par virement, que l'administration vérifie. Achats et dépenses se saisissent aussi sans réseau, et chacun est prévenu de ce qui l'attend. Un commerçant peut enfin ouvrir sa boutique en ligne : l'acheteur commande sans compte, paie à la livraison, et la commande devient une vente sans ressaisie.** L'application est prête à être installée sur un serveur ; ce qui reste avant de l'ouvrir au public dépend de vous ([liste](#avant-douvrir-au-public)).

## Chiffres vérifiés

| Mesure | Résultat |
|---|---|
| Tests backend | 825 réussis, 0 échec (avant la phase 1 : 144 réussis et 62 échoués, sur 206) |
| Tests frontend | 439 réussis sur 439 |
| Parcours dans un navigateur (Edge), images de production | 51 réussis, 0 échec, 2 non joués : l'assistant demande un service d'IA simulé, absent de ces images |
| Parcours sur ARM64, sous émulation | 5 réussis sur 5 : photos, PDF, Excel, commande, pièce jointe |
| `npm run build` | Réussi (audit : échec) |
| Erreurs TypeScript et ESLint | 0 |
| Migrations | 92, toutes appliquées |
| 100 personnes simultanées, version 1.0.0 | 95 % des réponses en moins de 203 ms (objectif : 500 ms) |
| Sauvegarde restaurée, version 1.0.0 | 29 137 lignes et un fichier joint retrouvés à l'identique, en 40 secondes |
| Failles connues | Bibliothèques : 0. Images de production, gravité haute ou critique : 0. Cela ne prouve pas l'absence de faille : voir l'[audit](docs/audit/AUDIT_1.3.0.md) |

Les 14 tests hérités qui échouaient encore sont alignés sur l'application, sans affaiblir ce qu'ils vérifient : ils appelaient des adresses qui n'existent pas ou attendaient l'inverse d'une règle que vous avez décidée. En les corrigeant, deux règles ont été précisées dans le code : l'assistant vérifie l'offre avant sa disponibilité, et la page des tarifs n'annonce plus deux fonctions qui n'existent pas (analyses avancées, accès à l'API).

Les anciens tests des invitations et de la double authentification passent désormais. Cinq fichiers d'anciens tests ont été corrigés, sans changer ce qu'ils exigent :
- un abonnement a été ajouté à leurs données de départ, car l'application n'ouvre jamais un espace sans abonnement ;
- dans `InvitationTest`, les vérifications impossibles à exécuter (fonctions qui n'existent pas, mauvaise façon d'observer l'e-mail) sont remplacées par leur équivalent ;
- dans `TwoFactorTest`, la désactivation utilise la route prévue par les spécifications, et les codes sont calculés par le service de l'application au lieu d'un paquet absent.

## État par domaine

| Domaine | État |
|---|---|
| Page d'accueil, tarifs | Opérationnel |
| Inscription, confirmation d'adresse, connexion, déconnexion, mot de passe oublié | Opérationnel |
| Envoi des e-mails | Opérationnel par SMTP réel ; à confier à un service dédié avant l'ouverture |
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
| Caba Market : vitrine, recherche, fiches, panier, commande sans compte, suivi | Opérationnel, **fermé au public** ; s'ouvre dans Administration > Caba Market > Réglages |
| Boutique en ligne : annonces, photos, tarifs par wilaya, commandes, réservation du stock | Opérationnel ; paiement en espèces seulement, aucun transporteur branché |
| Compte d'acheteur : historique, adresses | Opérationnel ; facultatif |
| Administration de Caba Market : validation, modération, réclamations, signalements | Opérationnel |
| Assistant : phrases, dictée, photos et PDF, questions | **Bientôt disponible.** Développé et testé avec un service simulé ; aucun appel ne part sans clé NVIDIA valable |
| Listes déroulantes et calendriers : recherche, drapeaux, clavier, téléphone, arabe, thème sombre | Opérationnel ; essayés sur ordinateur, tablette et téléphone |
| Achats et dépenses sans connexion, envoi unique, conflits | Opérationnel ; les saisies partent quand l'application est ouverte |
| Notifications, résumé quotidien par e-mail, relance d'un client | Opérationnel ; rien n'est envoyé aux clients sans le commerçant |
| Mise à jour de l'application dans le navigateur | Automatique au changement de page ; jamais pendant une saisie |
| Isolation entre entreprises | Deux contrôles : l'application, puis PostgreSQL. Toutes les adresses de l'API sont testées |
| Équipe : invitations, rôles, journal, paramètres de l'espace | Opérationnel |
| Abonnements : offres, paiement par virement, changement d'offre, lecture seule à l'échéance, rappels par e-mail | Opérationnel ; **coordonnées bancaires à saisir dans Administration > Réglages**, sans quoi personne ne peut payer |
| Double authentification | Opérationnel ; obligatoire pour un `SuperAdmin`, au choix pour les autres |
| Administration de la plateforme (`SuperAdmin`), paiements à vérifier, revenus encaissés | Opérationnel |
| Rapports, exports Excel et PDF, récupération de toutes ses données | Opérationnel |
| Docker, développement | Opérationnel |
| Production : HTTPS, mises à jour, retour arrière, sauvegardes chiffrées, surveillance | Installée, chargée et restaurée sur une copie jetable ; pas encore sur un vrai serveur |
| Contrôles automatiques à chaque envoi sur GitHub | Écrits, jamais lancés sur GitHub : ils tournent sur la branche `main` ou sur une demande de fusion. La branche de travail y est jusqu'à la version 1.0.0, dans un dépôt **public** ; les versions suivantes ne sont pas envoyées |

## Avant d'ouvrir au public

Ces points dépendent de vous. Le [guide de mise en production](docs/MISE_EN_PRODUCTION.md) explique l'installation pas à pas.

1. Choisir un serveur, un nom de domaine et un service d'envoi d'e-mails (Gmail limite le nombre d'envois par jour). Pour commencer sans payer : le [guide d'hébergement gratuit](docs/DEPLOYMENT_GUIDE_FREE.md).
2. Prévoir une deuxième machine où recopier les sauvegardes.
3. Fournir la clé NVIDIA, puis vérifier la lecture de vraies factures. Les photos sont envoyées à un service situé hors d'Algérie.
4. Saisir vos coordonnées bancaires dans Administration > Réglages.
5. Fixer les prix et limites définitifs des offres.
6. Faire confirmer par un comptable les mentions et la taxe des factures.
7. Faire rédiger les conditions d'utilisation et la politique de confidentialité.
8. Faire faire un test d'intrusion par une personne extérieure au projet.
9. Pour Caba Market : prendre les [décisions listées](docs/CABA_MARKET.md#décisions-qui-vous-reviennent), et faire vérifier les obligations du commerce électronique (loi n° 18-05) par un professionnel.

Les anciens mots de passe exposés dans l'historique ne servent pas en production : l'installation en crée de nouveaux. Ne publiez pas cet historique pour autant.

## Limites connues

- La table des comptes (nom, adresse) n'est protégée que par l'application, pas par PostgreSQL : une même personne peut appartenir à plusieurs entreprises.
- Aucun essai sur un vrai téléphone ni sur un vrai serveur ARM : la [liste à suivre](docs/audit/AUDIT_1.3.0.md#à-vérifier-à-la-main) est prête.
- L'application tient sur un seul serveur. Au-delà d'environ 150 personnes en même temps, il faut refaire la mesure et sans doute un serveur plus puissant.
- Caba Market n'a ni paiement électronique, ni transporteur, ni commission. [Autres limites](docs/CABA_MARKET.md#limites).
- Une panne du serveur peut faire perdre jusqu'à 30 minutes de saisie, délai entre deux sauvegardes.

## Rapports détaillés

- [Audit de la version 1.3.0](docs/audit/AUDIT_1.3.0.md)
- [Dossier de présentation](docs/presentation/README.md)
- [Entreprise de démonstration](docs/DEMONSTRATION.md)
- [Les quatre environnements](docs/ENVIRONMENTS.md)
- [Guide d'hébergement gratuit](docs/DEPLOYMENT_GUIDE_FREE.md)
- [Audit de reprise](docs/audit/AUDIT_REPRISE.md)
- [Guide d'utilisation](docs/GUIDE_UTILISATEUR.md)
- [Architecture technique](docs/ARCHITECTURE.md)
- [Schéma de la base de données](docs/SCHEMA.md)
- [API](docs/API.md)
- [Caba Market : conception, mesures, décisions](docs/CABA_MARKET.md)
- [Règles de calcul et de gestion](docs/REGLES_METIER.md)
- [Composants de sélection](docs/COMPOSANTS.md)
- [Mettre en ligne, sauvegarder, surveiller](docs/MISE_EN_PRODUCTION.md)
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
