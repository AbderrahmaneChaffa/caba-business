# Audit de la version 1.3.0

**29 décembre 2026.** Pour la personne qui décide de la mise en ligne, et pour celle qui l'exécute.

**Conclusion.** Aucune faille grave connue ne reste dans les bibliothèques ni dans les images, et l'isolation entre entreprises tient à tous les essais. L'application peut être installée sur un serveur d'essai. Avant d'y accueillir de vrais commerçants, il faut encore un test d'intrusion par une personne extérieure et les vérifications manuelles [ci-dessous](#à-vérifier-à-la-main).

**Un point demande votre décision : le dépôt GitHub est public.**

## GitHub

| Contrôle | Constat |
|---|---|
| Adresse | `github.com/AbderrahmaneChaffa/caba-business` |
| Visibilité | **Publique** depuis sa création, le 27 décembre 2026. Aucune copie (« fork ») connue |
| Branches distantes | Une seule, `recovery/phase-0-baseline` |
| Version en ligne | `7211834`, version 1.0.0, 73 commits |
| Version locale | En avance : les versions 1.1.0, 1.2.0 et 1.3.0 ne sont pas envoyées |
| Origine des envois | Boutons « Publier » et « Synchroniser » de VS Code, les 27 et 28 décembre. Aucun par l'assistant |
| Branche `master` | Locale seulement. Elle contient l'ancien historique avec des secrets : **ne jamais l'envoyer** |
| Secrets dans l'historique en ligne | Aucun trouvé : analyse Gitleaks, puis recherche des valeurs réelles des fichiers `.env` et des mots de passe de démonstration |
| `.gitignore` | Couvre `.env*`, sauvegardes, clés, fichiers joints et comptes de démonstration |
| Contrôles automatiques | Écrits, jamais lancés : ils ne tournent que sur `main` ou sur une demande de fusion |

**Ce que cela implique**

- Tout le monde peut lire le code de la version 1.0.0. Ce n'est pas une fuite de secret, mais un choix à faire. Pour le rendre privé : GitHub > *Settings* > *General* > *Change repository visibility*.
- Votre adresse e-mail figure comme auteur des 73 commits. Pour les prochains, GitHub propose une adresse masquée : *Settings > Emails*.
- Dans VS Code, « Synchroniser » envoie aussitôt. Pour l'éviter, préférer « Commit » seul.

Aucune rotation de secret n'est nécessaire à cause de GitHub.

## Bibliothèques

| | Avant | Après |
|---|---|---|
| Interface (`npm audit`) | 13 alertes, dont celle de Zod | **0** |
| Serveur (`composer audit`) | 0 | **0** |
| Images de production (Trivy, gravité haute ou critique) | 65 | **0**, en x86 comme en ARM64 |

| Bibliothèque | Avant | Après | Raison |
|---|---|---|---|
| Zod | 3 | 4.6.7 | Une saisie piégée pouvait bloquer l'onglet de celui qui la tapait |
| Vite et Vitest | 5 et 2 | 6.4.6 et 4.1.12 | Du code pouvait être exécuté depuis le réseau quand le serveur de développement y était exposé. Le port 5173 n'est plus joignable que de cet ordinateur |

**Laissé volontairement** : React 18, Tailwind 3, `spatie/laravel-permission` 6 et quelques autres ont une version majeure plus récente, sans alerte de sécurité sur la nôtre. Les changer demande un travail à part, avec tous les essais.

## Défauts trouvés et corrigés

Les images de production n'avaient encore jamais servi à un parcours complet. Les faire tourner a révélé :

| Défaut | Effet | Correction |
|---|---|---|
| Extension `exif` absente de l'image | Impossible d'ajouter une photo JPEG | Ajoutée. La construction s'arrête désormais s'il manque une extension |
| Journaux écrits dans un fichier temporaire | Une erreur en production restait invisible | Écrits dans les journaux de Docker, avec un essai automatique |
| Droit manquant sur la base | L'écran *Administration > Système* tombait en erreur | Droit donné |
| Moins de 12 requêtes simultanées réglées | PHP refusait de démarrer sur un petit serveur | Réglages calculés |
| JIT de PHP sur ARM64 | Une requête sur dix bloquée, sous émulation | Désactivé sur ARM64 |
| Restauration ratée | Le site restait arrêté | Il est relancé avec la base en place |
| Base venue d'un ordinateur de développement | Restauration impossible | Corrigé et répété |
| Accueil de Caba Market sur téléphone | « électroménager » coupé au milieu du mot | Icône placée au-dessus du nom |
| Administration de Caba Market | Numéros de wilaya affichés un instant avant les noms | Attente affichée à la place |

## Sécurité, relue à la main

| Sujet | Constat |
|---|---|
| Session | Cookie illisible par la page, limité au site, chiffré en transit hors développement. Une requête venue d'un autre site est refusée |
| Mots de passe et codes | 5 essais par minute pour une adresse et un compte, 20 par adresse IP. Double authentification obligatoire pour le SuperAdmin |
| Isolation | Deux contrôles : l'application, puis les règles de PostgreSQL. Le compte de l'application ne possède aucune table |
| Rôles | Chaque adresse de l'API est essayée avec un membre d'une autre entreprise ; chaque rôle est rejoué dans le navigateur |
| Commandes de Caba Market | Prix recalculés par le serveur, stock verrouillé, double envoi sans effet. Une commande se consulte avec son lien secret, ou avec numéro et téléphone |
| Paiements | Aucun paiement en ligne. Virements d'abonnement vérifiés à la main |
| Fichiers | Contenu contrôlé, photos redessinées par le serveur, documents privés servis par l'API seulement |
| Exports | Requêtes paramétrées, texte sans formule dans Excel |

**Faiblesses restantes, connues**

- Un attaquant disposant de nombreuses adresses IP peut essayer davantage de mots de passe sur un même compte. La double authentification l'arrête ; elle est au choix pour un commerçant.
- Changer `APP_KEY` rend inutilisables les liens de suivi déjà envoyés aux acheteurs. Ils gardent le numéro et le téléphone.
- La table des comptes n'est protégée que par l'application, pas par PostgreSQL.

Un outil automatique ne voit que les failles déjà publiées, et une relecture par son auteur a ses angles morts. **« 0 alerte » ne veut pas dire « sans vulnérabilité ».**

## Essais rejoués

| Suite | Résultat |
|---|---|
| Backend, sur PostgreSQL | 825 réussis, 0 échec |
| dont l'entreprise de démonstration : refus en production, chiffres cohérents, remise à zéro, isolation | 22 |
| Interface | 439 réussis, 0 échec, y compris avec deux suites lancées en même temps |
| Parcours dans Edge, sur les images de production : comptes, catalogue, voyages, achats, dépenses, stock, ventes, factures, rapports, équipe, hors connexion | 48 réussis, 2 non joués |
| Parcours d'administration : SuperAdmin, abonnements, modération de Caba Market | 3 réussis |
| Rôles : menu, actions et pages refusées, pour les cinq rôles | Compris ci-dessus |
| ARM64, sous émulation | 5 parcours réussis, puis restauration d'une base de 521 comptes |
| Restauration sur le site de démonstration, en x86 | Réussie en 1 min 07 : mêmes 245 ventes et 17 comptes, site relancé |
| Types et règles d'écriture du code | 0 erreur |

**Les deux parcours non joués** concernent l'assistant : ils demandent un faux service d'IA, absent des images de production. L'assistant est de toute façon annoncé « Bientôt disponible ».

**Deux essais ont été corrigés, sans affaiblir ce qu'ils vérifient.** Le parcours des rôles lisait « Assistant Bientôt » au lieu d'« Assistant » : la pastille est maintenant ignorée. Celui des voyages cliquait avant l'arrivée de la page : il l'attend.

**Un défaut de la suite d'essais de l'interface a aussi été corrigé.** Quand l'ordinateur était très occupé, quelques essais échouaient au hasard, parce que la première page n'avait que 8 secondes pour se charger. Elle en a maintenant 20. Aucune vérification n'a changé.

## À vérifier à la main

Non fait : ces essais demandent une personne et de vrais appareils. Les parcours automatiques utilisent Edge sans écran et un format de téléphone simulé.

**Sur Edge, puis sur Chrome** — `http://localhost:8080`, comptes dans [DEMONSTRATION.md](../DEMONSTRATION.md#les-comptes)

- [ ] Connexion, déconnexion, mot de passe refusé, adresse gardée par le navigateur
- [ ] Voyage, achat en euros, réception, dépense, coût de revient
- [ ] Vente à crédit, encaissement, facture PDF ouverte puis imprimée
- [ ] Rapport exporté en Excel, ouvert dans Excel
- [ ] Photo ajoutée par glisser-déposer
- [ ] Passage en arabe, puis en thème sombre
- [ ] Zoom à 150 %, puis navigation au clavier seul
- [ ] Caba Market : recherche, panier, commande, suivi

**Sur un vrai téléphone**, Android puis iPhone si possible. L'adresse locale n'est visible que de l'ordinateur : à faire sur le serveur d'essai.

- [ ] Toucher les menus et les listes ; aucun débordement sur le côté
- [ ] Clavier numérique sur les montants ; le champ reste visible au-dessus du clavier
- [ ] **Photo prise avec l'appareil**, dans le bon sens une fois ajoutée
- [ ] Installation sur l'écran d'accueil
- [ ] Mode avion : saisir une dépense, revenir en ligne, vérifier qu'elle est enregistrée une seule fois
- [ ] Commande sur Caba Market, puis bouton d'appel et bouton WhatsApp de la boutique
- [ ] E-mail de confirmation reçu et ouvert depuis le téléphone

| Appareil | Navigateur | Date | Par | Résultat |
|---|---|---|---|---|
| | | | | |
