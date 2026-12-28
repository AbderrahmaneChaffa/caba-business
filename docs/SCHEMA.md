# Schéma de la base

PostgreSQL 16, 89 tables. Les migrations de `backend/database/migrations` font foi ; ce document en donne le plan, relevé sur la base le 28 décembre 2026.

## Règles communes

- **Un espace, ses lignes.** Une table d'entreprise porte `workspace_id`. PostgreSQL filtre lui-même les lignes selon l'espace en cours, en plus de l'application ([sécurité](ARCHITECTURE.md#isolation-des-données)). Un test échoue si une nouvelle table l'oublie.
- **Pas de lien entre deux espaces.** Une clé étrangère porte aussi l'espace : `(sale_id, workspace_id)`. Une vente ne peut donc pas citer le client d'un autre.
- **Identifiants** : UUID.
- **Argent et quantités** : `numeric(18,6)`, jamais de virgule flottante. Des contraintes refusent les valeurs négatives.
- **Rien ne s'efface en silence.** Un paiement, un mouvement de stock ou une facture s'annule par une nouvelle écriture.

## Le cœur

```mermaid
erDiagram
    workspaces ||--o{ workspace_members : emploie
    users ||--o{ workspace_members : ""
    trips ||--o{ purchases : ""
    suppliers ||--o{ purchases : ""
    purchases ||--|{ purchase_items : ""
    products ||--o{ purchase_items : ""
    purchase_items ||--o{ expense_allocations : ""
    expenses ||--o{ expense_allocations : "répartie sur"
    purchase_items ||--o{ inventory_batches : "reçue en"
    inventory_batches ||--o{ stock_movements : ""
    customers ||--o{ sales : ""
    sales ||--|{ sale_items : ""
    sale_items ||--o{ sale_item_batches : ""
    inventory_batches ||--o{ sale_item_batches : "sort au coût du lot"
    sales ||--o{ sale_payments : ""
    sales ||--o{ invoices : ""
```

## Caba Market

La place de marché ne recopie ni le produit, ni le stock, ni la vente : elle les cite.

```mermaid
erDiagram
    workspaces ||--o| stores : ouvre
    stores ||--o{ store_delivery_rates : ""
    stores ||--o{ listings : ""
    products ||--o| listings : "est publié par"
    market_categories ||--o{ listings : ""
    listings ||--o{ listing_variants : ""
    market_checkouts ||--|{ market_orders : ""
    stores ||--o{ market_orders : recoit
    market_orders ||--|{ market_order_items : ""
    market_orders ||--o| sales : "devient, une fois acceptée"
    market_orders ||--o{ market_order_events : ""
    market_orders ||--o{ market_cases : ""
    market_cases ||--|{ market_case_messages : ""
    users ||--o{ customer_addresses : ""
```

## Tables

Les liens vers l'espace et vers la personne qui a saisi sont omis.

### Comptes et espaces

| Table | Contenu | Liée à |
|---|---|---|
| `users` | une personne, et le type de compte (commerçant ou acheteur) | — |
| `workspaces` | une entreprise | — |
| `workspace_members` | qui travaille dans quel espace, avec quel rôle | `roles` |
| `workspace_invitations` | invitations en attente | `roles` |
| `workspace_settings` | réglages d’un espace : factures, prix, alertes | — |
| `roles` | rôles, communs ou propres à un espace | — |
| `permissions` | droits | — |
| `role_has_permissions` | droits de chaque rôle | `roles`, `permissions` |
| `personal_access_tokens` | sessions ouvertes | — |
| `password_reset_tokens` | demandes de nouveau mot de passe | — |
| `support_accesses` | accès d’assistance accordés par un espace | — |
| `audit_logs` | journal d’un espace : qui a changé quoi | — |

### Plateforme et abonnements

| Table | Contenu | Liée à |
|---|---|---|
| `plans` | offres et leurs limites | — |
| `subscriptions` | abonnement d’un espace | `plans` |
| `payment_proofs` | virements et leur preuve | `plans`, `subscriptions`, `payment_methods` |
| `platform_logs` | journal de l’administration | — |
| `announcements` | annonces aux commerçants | — |
| `system_settings` | réglages de la plateforme | — |
| `notifications` | notifications de chaque personne | — |
| `notification_preferences` | ce que chacun veut recevoir | — |
| `idempotency_keys` | saisies déjà enregistrées, contre les doubles envois | — |

### Références

| Table | Contenu | Liée à |
|---|---|---|
| `currencies` | devises | — |
| `units` | unités de mesure | `units` |
| `product_categories` | catégories d’un espace | — |
| `expense_categories` | types de dépense | `expense_categories` |
| `payment_methods` | moyens de paiement | — |
| `warehouses` | dépôts | — |

### Produits et prix

| Table | Contenu | Liée à |
|---|---|---|
| `suppliers` | fournisseurs | `payment_methods`, `currencies` |
| `supplier_contacts` | leurs interlocuteurs | `suppliers` |
| `products` | fiche produit | `units`, `suppliers`, `product_categories` |
| `product_variants` | variantes : taille, couleur | `units`, `products` |
| `product_packagings` | contenu d’un carton, d’un lot | `units`, `products` |
| `product_images` | photos | `products`, `product_variants` |
| `product_prices` | prix décidés, avec leur historique | `units`, `products`, `product_variants` |

### Voyages, achats et dépenses

| Table | Contenu | Liée à |
|---|---|---|
| `trips` | voyage | `currencies`, `exchange_rates` |
| `trip_budgets` | budget par type de dépense | `expense_categories`, `trips` |
| `exchange_rates` | taux saisis, avec leur date | `currencies`, `trips` |
| `currency_exchanges` | carnet de change | `currencies`, `trips` |
| `purchases` | achat | `currencies`, `exchange_rates`, `suppliers`, `trips` |
| `purchase_items` | ses lignes | `units`, `products`, `product_variants`, `purchases` |
| `purchase_payments` | ses paiements | `payment_methods`, `currencies`, `exchange_rates`, `purchases` |
| `purchase_receptions` | réceptions | `purchases`, `warehouses` |
| `purchase_reception_items` | quantités reçues | `purchase_items`, `purchase_receptions` |
| `expenses` | dépense | `currencies`, `exchange_rates`, `expense_categories`, `trips`, `purchases` |
| `expense_allocations` | part de chaque dépense portée par chaque ligne d’achat | `purchase_items`, `expenses` |
| `landed_costs` | coûts de revient calculés, par version | `purchases`, `purchase_items` |
| `documents` | pièces jointes | — |

### Stock

| Table | Contenu | Liée à |
|---|---|---|
| `inventory_batches` | lot en stock : quantité restante et coût | `currencies`, `exchange_rates`, `products`, `product_variants`, `purchase_items`, `warehouses`, `inventory_adjustments`, `inventory_transfers`, `purchase_receptions` |
| `stock_movements` | chaque entrée ou sortie ; ne se modifie jamais | `products`, `product_variants`, `warehouses`, `inventory_batches` |
| `inventory_adjustments` | corrections | `products`, `product_variants`, `warehouses` |
| `inventory_transfers` | transferts entre dépôts | `warehouses` |

### Ventes

| Table | Contenu | Liée à |
|---|---|---|
| `customers` | clients d’un espace | `currencies` |
| `sales` | vente ; `source` dit si elle vient de Caba Market | `currencies`, `exchange_rates`, `trips`, `warehouses`, `customers` |
| `sale_items` | ses lignes | `units`, `products`, `product_variants`, `sales` |
| `sale_item_batches` | lots sortis, à leur coût | `purchase_items`, `inventory_batches`, `sale_items` |
| `sale_payments` | paiements et remboursements | `payment_methods`, `currencies`, `exchange_rates`, `sales` |
| `sale_returns` | retours | `warehouses`, `sales` |
| `sale_return_items` | quantités rendues | `sale_items`, `sale_returns` |
| `sale_return_batches` | lots remis en stock | `inventory_batches`, `sale_item_batches`, `sale_return_items` |
| `invoices` | factures et avoirs | `sales`, `invoices`, `sale_returns` |

### Caba Market

| Table | Contenu | Liée à |
|---|---|---|
| `stores` | boutique : une par espace au plus | `warehouses` |
| `store_delivery_rates` | tarif et délai par wilaya | `stores` |
| `market_categories` | catégories publiques | — |
| `listings` | annonce d’un produit, avec son prix public | `units`, `products`, `stores`, `market_categories` |
| `listing_variants` | variantes proposées | `product_variants`, `listings` |
| `market_checkouts` | un envoi de panier | — |
| `market_orders` | commande d’une boutique | `warehouses`, `customers`, `sales`, `stores`, `market_checkouts` |
| `market_order_items` | ses articles, prix et noms figés | `units`, `products`, `product_variants`, `listings`, `market_orders` |
| `market_order_events` | ses changements d’état | `market_orders` |
| `customer_addresses` | adresses d’un acheteur | — |
| `market_cases` | réclamations et signalements | `stores`, `listings`, `market_orders` |
| `market_case_messages` | leurs messages | `market_cases` |

### Assistant

| Table | Contenu | Liée à |
|---|---|---|
| `ai_usage_logs` | consommation du service d’IA | — |

### Réservées

Créées avant la reprise du projet, sans usage dans le code actuel : `ai_prompts`, `ai_quotas`, `voice_sessions`, `ocr_results`, `price_suggestions`, `profitability_snapshots`, `trip_summaries`, `usage_tracking`, `exchange_rate_notebooks`, `webhooks`, `activity_log`, `unit_conversions`. Elles restent en place, car aucune table ne se supprime sans votre accord.

### Technique

Tenues par Laravel et par le paquet des rôles : `migrations`, `failed_jobs`, `model_has_roles`, `model_has_permissions`.
