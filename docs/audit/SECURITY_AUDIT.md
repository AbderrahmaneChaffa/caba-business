# 5. Audit de sécurité

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Conclusion.** L'isolation entre entreprises n'est **pas** assurée. Une fuite est reproduite en HTTP, et aucun modèle n'est filtré automatiquement. Ne pas ouvrir l'application à de vrais clients dans cet état.

## Test d'isolation reproductible

Alice est membre de l'espace A uniquement. Elle interroge l'espace B avec son propre jeton, sur PostgreSQL.

| Requête d'Alice sur B | Attendu | Obtenu |
|---|---|---|
| `GET /workspaces/B/members` | 403 | **200, avec nom et e-mail de Bob** |
| `GET /workspaces/B/members/{id}` | 403 | **200** |
| `GET /workspaces/B/roles` | 403 | **200, avec le rôle personnalisé de B** |
| `GET`, `PUT`, `DELETE /workspaces/B` | 403 | 403 |

La suite de tests du projet montre la même fuite, plus celle des permissions.

## Défauts

### SEC-01 : fuite des membres et rôles entre entreprises (Critical) [E]
- **Description** : la liste d'exceptions du middleware contient `api/v1/workspaces`, comparée par début de chaîne. Toutes les routes `/workspaces/*` échappent donc au contrôle. `ValidateWorkspaceAccess` laisse ensuite passer quand aucun espace n'est défini, et les contrôleurs de lecture ne vérifient pas l'appartenance.
- **Fichiers** : `app/Http/Middleware/ResolveTenant.php:74-93`, `ValidateWorkspaceAccess.php:22-25`, `MemberController.php:20,146`, `RoleController.php:19,119,298`
- **Conséquence** : tout utilisateur connecté qui possède l'identifiant d'un espace lit ses membres, leurs e-mails et ses rôles.
- **Correction** : comparer la route exacte, refuser par défaut, vérifier l'appartenance dans un point unique.
- **Dépendances** : aucune.

### SEC-02 : aucun modèle n'est filtré par espace (Critical) [E]
- **Description** : le trait `BelongsToWorkspace` n'est utilisé par aucun modèle. Avec l'espace A actif, une requête sur `Trip` renvoie les voyages de A et de B. Le trait lui-même ne filtre rien si aucun espace n'est défini.
- **Fichiers** : `app/Concerns/BelongsToWorkspace.php`, `app/Models/`
- **Conséquence** : chaque futur module métier fuirait par défaut. Aujourd'hui, aucune route métier n'est exposée.
- **Correction** : appliquer le trait à tous les modèles concernés, et lever une erreur sans espace actif.
- **Dépendances** : DB-05. À faire avant tout module métier.

### SEC-03 : secrets dans Git (High) [E]
Voir STR-02. L'`APP_KEY` réelle est dans l'historique local.
- **Fichiers** : `.env`, `backend/.env`
- **Conséquence** : publication de la clé au premier envoi distant.
- **Correction** : retirer du suivi, régénérer la clé, nettoyer l'historique avant tout envoi.
- **Dépendances** : votre accord, car `.env` est protégé par la règle d'audit.

### SEC-04 : un administrateur pourrait se nommer propriétaire (High) [L]
- **Description** : le changement de rôle ne compare pas les niveaux. L'essai HTTP s'arrête sur l'erreur 500 de BE-01, donc la faille est aujourd'hui masquée, pas corrigée.
- **Fichier** : `app/Http/Controllers/Api/MemberController.php:213`
- **Conséquence** : prise de contrôle d'un espace dès que les rôles fonctionneront.
- **Correction** : interdire d'attribuer un rôle supérieur ou égal au sien, et réserver `owner` à un transfert dédié.
- **Dépendances** : à livrer **en même temps** que BE-01.

### SEC-05 : l'en-tête d'espace n'est pas comparé à l'URL (High) [L]
- **Description** : `X-Workspace-ID` est prioritaire sur l'espace de l'URL, sans vérifier qu'ils sont identiques.
- **Fichier** : `app/Http/Middleware/ResolveTenant.php:104`
- **Conséquence** : contrôle fait sur A, action faite sur B.
- **Correction** : refuser si les deux diffèrent.
- **Dépendances** : SEC-01.

### SEC-06 : détails techniques renvoyés au client (High) [E]
- **Description** : hors environnement `production`, l'API renvoie la trace et les messages SQL. Exemple : une réponse de 12 Ko à une inscription en échec. Aucun mot de passe en clair n'y a été trouvé.
- **Fichier** : `app/Exceptions/Handler.php:137-166`
- **Conséquence** : un serveur de préproduction exposerait sa structure interne.
- **Correction** : dépendre de `APP_DEBUG`, avec un message neutre par défaut.
- **Dépendances** : aucune.

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| SEC-07 | High | 32 avis de sécurité sur 10 paquets PHP ; 3 côté npm, dont 2 élevés [E] | `composer.lock`, `package-lock.json` | Failles connues, dont une élevée dans `guzzle` | Mises à jour mineures ciblées, puis tests | TST-01 |
| SEC-08 | High | `isSuperAdmin()` est vrai pour tout propriétaire d'un espace [L] | `app/Models/User.php:162` | Tout client serait super-administrateur si la méthode était utilisée ; elle ne l'est pas | Supprimer, créer un vrai rôle plateforme | aucune |
| SEC-09 | Medium | Le jeton est gardé dans `localStorage` [L] | `frontend/src/store/authStore.ts:59` | Vol possible en cas de faille XSS | Cookie HttpOnly avant la production | FE-03 |
| SEC-10 | Medium | Réinitialiser le mot de passe ne révoque pas les jetons [L] | `AuthController.php:222` | Un voleur de session reste connecté | Révoquer tous les jetons | aucune |
| SEC-11 | Medium | Tous les proxys sont acceptés [L] | `TrustProxies.php:15` | Adresse IP falsifiable, limitation de débit contournable | Limiter au réseau nginx | BE-07 |
| SEC-12 | Medium | Mots de passe d'exemple écrits dans les fichiers Docker [E] | `docker/php/php.ini:33`, `supervisord.conf` | Réutilisation en production | Variables d'environnement | INF-01 |
| SEC-13 | Medium | Ports 80, 443 et 5173 ouverts sur toutes les interfaces [E] | `docker-compose.yml:89-122` | Accessible depuis le réseau local | Limiter à `127.0.0.1` | aucune |
| SEC-14 | Medium | CSP de production avec `unsafe-inline` et `unsafe-eval` [L] | `docker/nginx/conf.d/prod.conf:69` | Protection XSS affaiblie | Retirer | build frontend |

## Non vérifié

Tests d'intrusion, envoi de fichiers (aucun endpoint), configuration de production en conditions réelles.
