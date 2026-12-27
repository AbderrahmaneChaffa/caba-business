# 9. Plan de stabilisation et de développement

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Rien de ce plan n'a commencé.** Chaque étape se termine par des preuves à valider avant la suivante. Le découpage en jours suit le rythme de vos validations, pas la durée d'écriture du code.

## Décisions attendues

| # | Question | Recommandation |
|---|---|---|
| 1 | Autoriser un commit de référence, puis un dépôt distant privé ? | Oui, avant toute correction |
| 2 | Autoriser le retrait des `.env` du suivi Git et une nouvelle `APP_KEY` ? | Oui : aucun utilisateur ni donnée chiffrée à perdre |
| 3 | Garder la 2FA dans la première version ? | Non : la désactiver proprement, la terminer avant la production |
| 4 | Autoriser les migrations correctives et les données de référence sur la base réelle ? | Oui, après sauvegarde et essai sur base jetable |

## Semaine de stabilisation

### Jour 1 : protéger le travail
- Commit de référence, branche `main`, `.gitignore` appliqué à `vendor`, aux journaux et aux `.env` (STR-01 à STR-05).
- Historique sans secret, puis dépôt distant privé.
- Images Docker reconstruites, `failed_jobs` créée, planificateur réduit aux commandes existantes (INF-01, INF-03, DB-06, BE-10).
- Mesure de la lenteur avant et après déplacement de `vendor` (INF-02).

**Validé si** : un clone neuf démarre, le planificateur reste actif 1 heure sans redémarrage, aucun secret dans l'historique.

### Jour 2 : rendre les tests fiables
- Tests sur PostgreSQL dédié, protection contre la base réelle (TST-01, TST-04).
- Factories manquantes, vrais seeders dans les tests (TST-02).
- Un test qui échoue pour chaque défaut critique ou élevé du backend.
- Un seul trait UUID (TD-01).

**Validé si** : 5 exécutions donnent le même résultat, et chaque échec restant est relié à un identifiant de ce dossier.

### Jour 3 : isoler les entreprises
- Middleware par route exacte, refus par défaut, en-tête comparé à l'URL (SEC-01, SEC-05).
- Filtrage automatique sur tous les modèles concernés (SEC-02), `workspace_id` sur les tables enfants (DB-05).

**Validé si** : pour chaque endpoint et chaque modèle, un test prouve qu'un membre de A n'obtient rien de B.

### Jour 4 : rôles et permissions
- Configuration Spatie, relation corrigée, circuit de droits unique (BE-01, TD-02, TD-03).
- Contrôle des niveaux livré en même temps (SEC-04).
- Seeders rejouables (DB-08).

**Validé si** : la matrice des 5 rôles et 69 permissions est testée, et 5 exécutions sont identiques.

### Jour 5 : comptes, espaces, équipe
- Inscription en transaction, essai accepté, e-mail envoyé (BE-02, BE-06, BE-09, BE-13).
- Profil, réglages, langue, bascule d'espace (BE-03, BE-04, BE-14 à BE-17).
- Membres et invitations jusqu'à l'acceptation (BE-05), réponse 429 correcte (BE-07), erreurs sans trace technique (SEC-06).

**Validé si** : le parcours HTTP complet passe sur PostgreSQL et Redis, sans aucune réponse 500.

### Jour 6 : faire fonctionner l'interface
- Build, ordre des providers, jeton, contrat d'API, fin de la boucle 401 (FE-01 à FE-05).
- Retrait des indicateurs inventés (FE-06), garde de route, ESLint.
- Base de traduction FR, AR et EN posée avant les écrans métier (FE-11).

**Validé si** : 0 erreur TypeScript, build réussi, et un test navigateur passe : inscription, vérification, connexion, tableau de bord vide, déconnexion.

### Jour 7 : préparer le métier et faire le point
- Migrations correctives : codes par espace, types, taux figés, conditionnement par produit (DB-01 à DB-04, DB-07, DB-09).
- Mises à jour de sécurité ciblées (SEC-07).
- CI verte, documentation corrigée, rapport de fin de stabilisation.

**Validé si** : tout ce qui précède passe en CI. Vous décidez alors du démarrage des modules.

**Si une étape déborde**, l'ordre reste le même et le jour 7 glisse. Les jours 1 à 4 ne doivent pas être raccourcis.

## Ensuite : modules métier

| Ordre | Contenu | Dépend de |
|---|---|---|
| 1 | Devises, taux, fournisseurs, produits, conditionnements | Stabilisation |
| 2 | Voyages et achats multidevises | 1 |
| 3 | Dépenses, répartition, **coût de revient** | 2 |
| 4 | Stock, ventes, paiements, marge | 3 |
| 5 | Tableau de bord et rapports réels | 4 |
| 6 | Abonnements et quotas | 1 |
| 7 | Saisie vocale et OCR, qui proposent sans jamais calculer | 2 et 3 |
| 8 | Préproduction, production, 2FA, PWA | tous |

**Test d'acceptation du moteur financier**, à écrire avant le code : 10 cartons de 40 pièces pour 100 EUR donnent 400 pièces, 10 EUR par carton et 0,25 EUR par pièce. Après répartition des dépenses, la somme des coûts unitaires doit retrouver exactement le total payé en DZD.

## Règles de travail

- Une correction, un test qui échouait avant et passe après.
- Aucune commande destructive sur la base réelle (`migrate:fresh`, `db:wipe`, `down -v`).
- Sauvegarde avant toute migration réelle.
- Ne pas lancer `dev.ps1 test` avant TST-04, ni `deploy.ps1 rollback` avant INF-12.
