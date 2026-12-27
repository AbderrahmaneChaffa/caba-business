# 3. Audit du frontend

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Conclusion.** Aucun écran ne s'affiche aujourd'hui. Vite répond bien sur le port 5173, mais l'application React ne démarre pas. Seize modules sur dix-sept sont des pages « bientôt disponible ».

## Essais réalisés (copie isolée, navigateur Edge) [E]

| Essai | Résultat |
|---|---|
| `vite build` | **Échec** : `../../services/api` introuvable depuis `Dashboard.tsx` |
| Ouverture de `/login`, `/dashboard` | Page blanche |
| Imports réparés dans la copie | Toujours blanche : `useAuth must be used within an AuthProvider` |
| Ordre des providers réparé en plus, API répondant 401 | Boucle de rechargement : 62 navigations en quelques secondes sur `/dashboard` |
| `tsc --noEmit` | 81 erreurs, dont 43 variables ou imports inutilisés |
| ESLint | S'arrête : une règle configurée n'existe pas |
| Tests | 0 fichier |
| `http://localhost/` | Page d'accueil par défaut de Laravel, pas React |
| `http://localhost:5173/src/main.tsx` | 500 |

## État des écrans

| Écran | État |
|---|---|
| Connexion, inscription, mot de passe oublié, réinitialisation, vérification e-mail, choix d'espace | Implémentés non testés, incompatibles avec l'API |
| Tableau de bord | Défaut confirmé : import cassé, tendances inventées (12,5 ; -3,2 ; 8,7 ; 15,3) |
| Voyages, fournisseurs, produits, achats, dépenses, taux, change, stock, ventes, clients, rentabilité, assistant vocal, rapports, abonnements, paramètres, administration | Placeholder (19 à 22 lignes chacun) |
| Arabe et anglais | Absents : aucune bibliothèque de traduction, textes français en dur |
| RTL | Partiellement implémenté : seule la direction de page change |
| PWA | Partiellement implémentée : pas d'icônes, `manifest.json` en 404 |
| shadcn/ui | Absent, seules les dépendances Radix sont là |

## Défauts

### FE-01 : le build échoue (Critical) [E]
- **Description** : `Dashboard.tsx` importe un fichier absent. `ComingSoon.tsx` importe aussi l'icône `Tool`, qui n'existe pas dans `lucide-react`.
- **Fichiers** : `src/modules/dashboard/Dashboard.tsx:3`, `src/shared/components/ComingSoon.tsx:2`
- **Conséquence** : aucune livraison possible ; les pages provisoires échouent aussi.
- **Correction** : créer `services/api/index.ts`, remplacer l'icône.
- **Dépendances** : aucune.

### FE-02 : l'application plante au premier affichage (Critical) [E]
- **Description** : `RTLProvider` utilise `useAuth()`, mais il est placé à l'extérieur de `AuthProvider`. L'erreur survient hors de `ErrorBoundary`.
- **Fichiers** : `src/App.tsx:49-102`, `src/shared/hooks/useRTL.tsx:18`
- **Conséquence** : page blanche partout.
- **Correction** : placer `RTLProvider` dans `AuthProvider`, et `ErrorBoundary` tout en haut.
- **Dépendances** : FE-01.

### FE-03 : les appels à l'API ne sont jamais authentifiés (Critical) [L]
- **Description** : le jeton est stocké mais jamais envoyé dans l'en-tête `Authorization`. Le mode cookie de Sanctum est désactivé côté serveur.
- **Fichier** : `src/services/api/apiClient.ts`
- **Conséquence** : 401 sur toute page protégée, même après connexion.
- **Correction** : ajouter le jeton aux requêtes.
- **Dépendances** : FE-04.

### FE-04 : frontend et backend ne parlent pas le même langage (Critical) [E]
- **Description** : principaux écarts :

| Frontend | Backend |
|---|---|
| `/auth/user`, `/auth/password`, `/auth/two-factor` | `/user`, `/user/password`, `/user/two-factor` |
| `data.data.access_token`, `refresh_token` | `token`, sans jeton de renouvellement |
| Inscription avec `first_name`, `last_name` | `name` obligatoire (422 vérifié) |
| `/auth/refresh`, `/members/me`, `/reports/*` | N'existent pas |
| Vérification d'e-mail en POST | Lien GET signé |
| Adresse de base `/api` | `/api/v1` |

- **Fichiers** : `src/services/auth/AuthContext.tsx:86-125`, `docker-compose.yml:117`
- **Conséquence** : ni inscription, ni connexion possibles depuis l'interface.
- **Correction** : fixer un contrat unique, celui du backend, avec des types partagés et un test par endpoint.
- **Dépendances** : BE-02, BE-06.

### FE-05 : boucle de rechargement sur erreur 401 (High) [E]
- **Description** : sur 401, le client tente un endpoint inexistant puis recharge `/login`. La page de connexion rappelle `/workspaces`, reçoit 401, et recommence.
- **Fichier** : `src/services/api/apiClient.ts:42-48`
- **Conséquence** : interface inutilisable et serveur sollicité en continu.
- **Correction** : ne charger les espaces qu'une fois connecté, et rediriger par le routeur.
- **Dépendances** : FE-03.

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| FE-06 | High | Indicateurs inventés affichés comme réels [L] | `Dashboard.tsx:149-150` | Décisions fausses de l'utilisateur | Retirer jusqu'aux vraies données | aucune |
| FE-07 | Medium | Les pages protégées ne renvoient pas vers la connexion [L] | `src/layouts/Layout.tsx` | Écran incohérent pour un visiteur | Garde de route | FE-03 |
| FE-08 | Medium | `AccessDenied` utilise une variable non définie [E] | `src/shared/components/AccessDenied.tsx` | Plantage au moment d'un refus | Corriger | aucune |
| FE-09 | Medium | Routes `/invite/:token` et `/settings/workspaces/new` absentes [L] | `src/App.tsx` | Liens morts | Ajouter avec la fonction | BE-05 |
| FE-10 | Medium | Deux `QueryClient` et deux enregistrements du service worker [L] | `src/main.tsx`, `src/App.tsx` | Cache incohérent | N'en garder qu'un | aucune |
| FE-11 | Medium | Pas d'internationalisation [L] | `src/` | Plus tard, chaque écran sera à reprendre | L'installer avant les écrans métier | aucune |
| FE-12 | Medium | ESLint inutilisable [E] | `eslint.config.js` | Aucun contrôle de qualité | Corriger la règle | aucune |

## À conserver

La pile technique, la structure des dossiers, les composants de mise en page, les formulaires d'authentification et les utilitaires de formatage, une fois les erreurs TypeScript corrigées.
