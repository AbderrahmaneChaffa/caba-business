# Architecture technique

Pour une personne qui reprend le code. Les règles de gestion sont dans [REGLES_METIER.md](REGLES_METIER.md), l'API dans [API.md](API.md), les tables dans [SCHEMA.md](SCHEMA.md) et la place de marché dans [CABA_MARKET.md](CABA_MARKET.md).

## Vue d'ensemble

```mermaid
flowchart LR
    B[Navigateur<br/>React] -->|HTTPS| N[nginx]
    N -->|fichiers compilés, photos publiques| B
    N -->|/api| P[PHP-FPM<br/>Laravel 13]
    P --> D[(PostgreSQL 16)]
    P --> R[(Redis<br/>cache, compteurs, file)]
    R --> Q[File d'attente<br/>e-mails]
    S[Planificateur] --> D
    S --> R
```

Un seul programme sert les deux espaces. Le commerçant travaille à la racine du site, l'acheteur sous `/market`, l'administration sous `/admin`. Ils partagent la base, l'API et les composants d'interface.

| Conteneur | Rôle |
|---|---|
| nginx | sert l'interface compilée, les photos publiques, et transmet `/api` |
| php-fpm | l'API |
| file d'attente | envoie les e-mails sans faire attendre la personne |
| planificateur | expiration des commandes, alertes du matin, abonnements, surveillance |
| postgres, redis | données ; cache et compteurs |

## Isolation des données

Deux contrôles indépendants. Si le premier a une erreur, le second tient.

1. **L'application.** Chaque modèle d'entreprise porte le filtre `BelongsToWorkspace`. Chaque adresse passe par `tenant`, `workspace` et une permission.
2. **PostgreSQL.** L'application travaille sous un rôle sans privilège, et `DatabaseGuard` annonce à chaque requête sa portée. Les règles de `RowSecurity` ne montrent que les lignes de cette portée.

| Portée | Qui | Ce que la base montre |
|---|---|---|
| un espace | un membre connecté | les lignes de cet espace |
| `market` | un visiteur | boutiques ouvertes, annonces publiées, photos, tarifs de livraison |
| `buyer:<compte>` | un acheteur connecté | ses commandes, en lecture, et ses adresses |
| `*` | administration, tâches planifiées | toutes, pour des contrôleurs qui choisissent leurs colonnes |

Une portée se change par `CurrentWorkspace` (`within`, `everywhere`, `enterMarket`), jamais à la main. Sans portée, la base ne montre rien.

## Backend

```
app/Http/Controllers/Api    une adresse, sa validation, sa réponse
app/Services                règles de gestion : vente, stock, coût, facture
app/Market                  boutique, annonce, panier, commande, réclamation
app/Billing                 abonnements et leur paiement
app/Reports                 un rapport par classe, pour l'écran, Excel et PDF
app/AI                      service d'IA, remplaçable par configuration
app/Support                 portées, sécurité par ligne, décimales
```

- **Argent** : `Brick\Math\BigDecimal`, jamais de `float`.
- **Stock** : `StockLedger` est le seul endroit qui le change.
- **Coût** : la sortie d'un lot garde son coût. Un coût recalculé crée une nouvelle version.
- **Une vente en ligne est une vente.** Accepter une commande appelle `SaleService`, comme une vente saisie au comptoir.
- **Verrous**, toujours dans cet ordre : vente, commande, espace, produits triés, annonces.
- **Double envoi** : `OnceOnly` enregistre la clé et l'opération dans la même transaction.
- **Journal** : `RecordsAudit` dans l'espace, `PlatformLog` pour l'administration.

## Interface

```
src/modules           un dossier par domaine ; « market » pour l'acheteur, « store » pour la boutique
src/shared            composants, traductions, types, calculs décimaux
src/services          API, session, espace de travail, saisie hors connexion
```

- **Traductions.** Les trois langues s'écrivent côte à côte dans `messages/modules` : un oubli ne compile pas. À la compilation, `messagesPlugin.ts` en fait un fichier par langue, et seule la langue affichée se télécharge.
- **Hors connexion.** Un service worker garde l'application sur l'appareil du commerçant. Il ne garde aucune réponse de l'API. Un visiteur de la vitrine ne l'installe pas.
- **Droits.** L'interface cache ce qu'une personne ne peut pas faire. C'est du confort : l'API refuse de toute façon.
- **Sélections et dates** : [COMPOSANTS.md](COMPOSANTS.md).

## Tests

| Quoi | Où | Avec quoi |
|---|---|---|
| Règles, droits, isolation | `backend/tests` | Pest sur un vrai PostgreSQL et un vrai Redis, séparés du développement |
| Écrans | `frontend/src/**/*.test.tsx` | Vitest, API simulée à la frontière du réseau |
| Parcours complets | `frontend/e2e` | Playwright dans un vrai navigateur, sur la version compilée |

Les commandes sont dans [LOCAL_SETUP.md](../LOCAL_SETUP.md#7-testing).

## Où brancher la suite

| Besoin | Endroit |
|---|---|
| Un autre service d'IA | `config/ai.php` ; aucun code si le service suit le format d'OpenAI |
| Une carte CIB ou Edahabia pour les abonnements | une classe `App\Billing\PaymentProvider` |
| Paiement électronique, transporteur ou commission sur Caba Market | [ce qui existe et ce qui manque](CABA_MARKET.md#ce-quil-faudra-ajouter) |
