# 2. Audit du backend

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md). Les défauts de sécurité sont dans [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

**Conclusion.** Le backend contient un socle de comptes et d'espaces de travail, dont une bonne partie échoue sur PostgreSQL. Aucun module métier n'existe : ni contrôleur, ni service, ni calcul de coût de revient.

## État des fonctions

| Fonction | État | Preuve |
|---|---|---|
| Connexion, déconnexion, mot de passe oublié | Implémentée et testée | 17 tests d'authentification passent sur SQLite ; connexion vérifiée en HTTP sur PostgreSQL |
| Inscription | Partiellement implémentée | 201 avec Redis, mais l'e-mail de vérification échoue et le compte est bloqué ensuite |
| Renvoi de l'e-mail de vérification | Défaut confirmé | 500 en HTTP |
| Profil, réglages, changement de mot de passe | Défaut confirmé | `PUT /user*` : 500 |
| Double authentification (2FA) | Défaut confirmé | Paquet absent, 0 test sur 6 |
| Espaces de travail : liste, modification | Partiellement implémentée | Liste 200, détail 500, bascule 500 |
| Membres : ajout | Défaut confirmé | 500 |
| Invitations | Défaut confirmé | 500 à l'envoi ; aucune route d'acceptation |
| Rôles et permissions | Défaut confirmé | Voir BE-01 |
| Abonnements, quotas | Partiellement implémentée | Tables et modèles seulement ; 0 test sur 29 |
| Voyages, fournisseurs, produits, achats, dépenses, taux, stock, ventes, clients | Absente | Routes commentées, aucun contrôleur |
| Coût de revient, conversions d'unités, prix conseillé, marge | Absente | Aucune ligne de calcul |
| IA vocale, OCR, tableau de bord, rapports | Absente | Tables seulement |

## Défauts critiques et élevés

### BE-01 : le contrôle des rôles ne fonctionne pas (Critical) [E]
- **Description** : trois causes se cumulent.
  1. `Role` réimporte le trait `HasPermissions`, ce qui remplace la relation d'origine. Le code lit `model_has_permissions` (0 ligne) alors que le seeder remplit `role_has_permissions` (24 lignes pour `staff`).
  2. Spatie utilise son propre modèle `Permission`, dont la clé est un entier, car `config/permission.php` n'est pas publié. Sur PostgreSQL : `operator does not exist: uuid = integer`.
  3. Sur SQLite, l'UUID est converti en entier : `4692c509…` devient `4692`. Les 69 permissions se réduisent à 32, 38 ou 40 identifiants selon le tirage.
- **Fichiers** : `app/Models/Role.php:13`, `app/Models/Permission.php:13`, `config/permission.php` (absent)
- **Conséquence** : sur PostgreSQL, toute action qui vérifie une permission répond 500. Dans les tests, un rôle peut recevoir au hasard un droit qu'il n'a pas.
- **Correction** : publier la configuration, déclarer nos modèles, retirer le trait en double, forcer la clé en chaîne.
- **Dépendances** : BE-06, TST-02.

### BE-02 : un nouveau compte est bloqué dès l'inscription (Critical) [E]
- **Description** : l'inscription crée l'espace avec le statut `trial`, mais le middleware exige `active`. Réponse : `403 Workspace is not active`.
- **Fichiers** : `app/Http/Middleware/ResolveTenant.php:139`, `app/Http/Controllers/Api/AuthController.php:24`
- **Conséquence** : aucun client en période d'essai ne peut utiliser l'application.
- **Correction** : accepter `trial` tant que `trial_ends_at` n'est pas dépassé.
- **Dépendances** : aucune.

### BE-03 : aucune modification du profil n'est possible (High) [E]
- **Description** : `User` range des objets dans ses attributs. À l'enregistrement, Laravel tente d'écrire une colonne `currentWorkspaceMembership` inexistante. La même erreur figure dans le journal réel.
- **Fichier** : `app/Models/User.php:146-156`
- **Conséquence** : 500 sur le nom, les réglages et le mot de passe.
- **Correction** : sortir ces valeurs des attributs, par un service de contexte ou une propriété dédiée.
- **Dépendances** : aucune.

### BE-04 : le détail d'un espace échoue (High) [E]
- **Description** : `Subscription` utilise `SoftDeletes`, mais la table n'a pas de colonne `deleted_at`.
- **Fichiers** : `app/Models/Subscription.php:12`, `app/Http/Controllers/Api/WorkspaceController.php:141`
- **Conséquence** : toute requête sur les abonnements échoue sur PostgreSQL.
- **Correction** : ajouter la colonne par une nouvelle migration, et transformer `currentSubscription` en vraie relation.
- **Dépendances** : aucune.

### BE-05 : ajouter ou inviter un membre est impossible (High) [E]
- **Description** : BE-01 bloque ces actions en premier. Derrière, trois autres erreurs attendent, déjà visibles dans les tests ou le journal :
  - `sometimes()` appelé sans son 3e argument ;
  - une notification passée à `Mail::send()` ;
  - `WorkspaceMember` non importé.
- **Fichiers** : `app/Http/Controllers/Api/MemberController.php:66`, `InvitationController.php:85,110,221`
- **Conséquence** : pas de travail en équipe. Aucune route ne permet non plus d'accepter une invitation.
- **Correction** : corriger les trois erreurs, puis créer le parcours d'acceptation.
- **Dépendances** : BE-01.

### BE-06 : les e-mails de vérification ne partent pas (High) [E]
- **Description** : le trait `HasUuid` laisse un objet UUID dans le modèle. Le job `VerifyEmail` échoue dans le worker : `Cannot access offset of type LazyUuidFromString`. La table `failed_jobs` manque, donc la cause est masquée par une seconde erreur.
- **Fichiers** : `app/Models/Concerns/HasUuid.php`, `app/Http/Controllers/Api/AuthController.php:83`
- **Conséquence** : l'inscription répond 201, mais l'utilisateur ne reçoit rien.
- **Correction** : convertir l'UUID en chaîne, créer `failed_jobs`, faire implémenter `MustVerifyEmail` à `User`.
- **Dépendances** : aucune. À faire avant BE-01.

### BE-07 : la limitation de débit répond 500 au lieu de 429 (High) [E]
- **Description** : `TooManyRequestsHttpException` reçoit un tableau à la mauvaise position. 90 occurrences dans le journal réel.
- **Fichier** : `app/Http/Middleware/ApiRateLimiter.php:26`
- **Conséquence** : le client ne sait pas qu'il doit attendre. Une seule clé par IP mélange en plus connexion et trafic normal.
- **Correction** : corriger l'appel et séparer les compteurs.
- **Dépendances** : aucune.

### BE-08 : activer la 2FA échoue, et une 2FA active bloque le compte (High) [E]
- **Description** : le paquet `google2fa` n'est pas installé. Si la 2FA est active en base, la connexion renvoie `requires_two_factor` sans jeton, et aucun endpoint n'accepte le code.
- **Fichiers** : `app/Http/Controllers/Api/UserController.php:124-176`, `AuthController.php:140`
- **Conséquence** : fonction inutilisable, blocage définitif possible.
- **Correction** : la terminer entièrement, ou la désactiver pour la première version.
- **Dépendances** : décision du porteur de projet.

### BE-09 : l'inscription n'est pas atomique (High) [E]
- **Description** : il n'y a pas de transaction. Si les rôles manquent, l'erreur 500 laisse un utilisateur et un espace orphelins.
- **Fichier** : `app/Http/Controllers/Api/AuthController.php:24-83`
- **Conséquence** : adresse e-mail prise par un compte inutilisable.
- **Correction** : `DB::transaction`, avec l'envoi d'e-mail après validation.
- **Dépendances** : aucune.

## Autres défauts

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| BE-10 | High | 13 des 15 commandes planifiées n'existent pas [E] | `app/Console/Kernel.php:18-48` | Ni expiration d'essai, ni renouvellement | Ne planifier que l'existant | INF-01 |
| BE-11 | High | Références à des classes absentes : 14 modèles, 12 policies, 20 événements, environ 28 listeners [E] | `AuthServiceProvider`, `AppServiceProvider`, `EventServiceProvider` | Erreurs fatales dès qu'on y touche ; Gates inutilisables | Retirer, puis recréer module par module | aucune |
| BE-12 | High | `UsageTracking::increment()` statique contredit Eloquent [E] | `app/Models/UsageTracking.php:54` | Erreur fatale au chargement de la classe | Renommer, déclarer `$table` | aucune |
| BE-13 | Medium | `resend-verification` est public mais lit `$request->user()` [E] | `AuthController.php:325` | 500 | Rechercher par e-mail, réponse neutre | BE-06 |
| BE-14 | Medium | `default_locale` exige 5 caractères parmi `fr`, `ar`, `en` [E] | `WorkspaceController.php:64,199` | Langue impossible à changer | `size:2` | aucune |
| BE-15 | Medium | La bascule d'espace utilise la session sur une API sans session [E] | `WorkspaceController.php:269` | 500 | S'appuyer sur l'en-tête, ou stocker le choix en base | aucune |
| BE-16 | Medium | L'accès à un espace par slug échoue sur PostgreSQL [E] | `ResolveTenant.php`, modèle `Workspace` | 500 | Liaison de route explicite | aucune |
| BE-17 | Medium | `settings` et `preferences` n'ont ni colonne ni droit d'écriture [L] | `UserController.php:206-219` | Réglages perdus sans message | Ajouter une colonne `jsonb` | BE-03 |
| BE-18 | Medium | Relations cassées : `Trip::summary`, `InventoryBatch::stockMovements`, `Role::users`, `ExchangeRate::source` [E] | `app/Models/` | Erreur au premier usage | Corriger avec le module concerné | BE-11 |
| BE-19 | Medium | Montants manipulés en `float` [L] | helpers, `Currency::format` et `parse` | Écarts d'arrondi | Décimaux (`bcmath`) partout | avant le moteur financier |
| BE-20 | Medium | Limites gratuites codées en dur, différentes du seeder (1 voyage contre 3, 30 produits contre 50) [L] | `CheckSubscription` | Quotas incohérents | Lire le plan en base | aucune |
| BE-21 | Medium | Route attrape-tout en premier : une URL inconnue renvoie du HTML 200 [E] | `routes/web.php` | Erreurs d'API masquées | Exclure `api/*`, la placer en dernier | aucune |
| BE-22 | Low | FormRequests inutilisées, plusieurs classes par fichier [L] | `app/Http/Requests/` | Validation dupliquée | Une classe par fichier, puis brancher | aucune |

## À conserver

- Les parcours connexion, déconnexion et mot de passe oublié.
- Les refus déjà corrects entre espaces : lecture, modification et suppression d'un espace étranger répondent bien 403 [E].
- Les seeders de référence, corrects sur une base vide.
- L'usage de `decimal` pour les montants dans le schéma.
