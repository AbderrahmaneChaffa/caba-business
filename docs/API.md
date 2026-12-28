# API

Adresse de base : `/api/v1`. L'interface React n'utilise que cette API. Les tableaux viennent de `php artisan route:list` au 28 décembre 2026 ; cette commande fait foi si le code a changé depuis. Les règles de gestion sont dans [REGLES_METIER.md](REGLES_METIER.md).

## Conventions

| Sujet | Règle |
|---|---|
| Format | JSON, en UTF-8. Un fichier s'envoie en `multipart/form-data`. |
| Session | Dans le navigateur, le jeton est dans un cookie `HttpOnly` que la page ne lit pas ; l'en-tête `X-Session` désigne la session de l'onglet. Un autre client envoie `Authorization: Bearer <jeton>`. |
| Langue | `Accept-Language: fr`, `ar` ou `en`, pour les messages de validation. |
| Montants et quantités | Des chaînes décimales (`"2500.000000"`), jamais des nombres à virgule flottante. |
| Dates | `2026-12-28` pour un jour ; ISO 8601 en UTC pour un instant. |
| Listes | `page` et `per_page` (100 au plus). Réponse : `data` et `meta` (`current_page`, `last_page`, `per_page`, `total`). |
| Envoi unique | `Idempotency-Key: <uuid>` sur une création : un second envoi rend le premier résultat. Obligatoire pour une commande de Caba Market. |

### Erreurs

```json
{ "error": { "code": "STOCK_RESERVED", "message": "…", "details": {} } }
```

| État HTTP | Sens |
|---|---|
| 401 `UNAUTHENTICATED` | pas de session, ou session terminée |
| 403 `ACCESS_DENIED` | connecté, mais sans ce droit |
| 404 `NOT_FOUND` | n'existe pas, ou appartient à un autre espace : la réponse est la même |
| 409 | l'état actuel l'empêche ; le code dit pourquoi (`INVALID_TRANSITION`, `CART_CHANGED`…) |
| 422 `VALIDATION_ERROR` | saisie refusée ; `errors` donne les messages par champ |
| 429 `RATE_LIMITED` | trop de demandes ; `Retry-After` dit quand recommencer |

### Limites par minute

120 demandes par personne. 600 par adresse IP pour la vitrine de Caba Market, 20 pour l'envoi de commandes. Cinq essais pour une connexion, une inscription, un mot de passe oublié, un signalement ou la recherche d'une commande.

### Accès

La colonne « Accès » cite la permission demandée. Une permission se lit toujours dans l'espace de l'adresse : la même personne peut être propriétaire ici et comptable ailleurs.

## Service et compte

### Service, offres et invitations

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/announcements` | compte connecté |
| GET | `/health` | sans compte |
| GET | `/health/watch` | sans compte |
| GET | `/invitations/{token}` | sans compte |
| POST | `/invitations/{token}/accept` | compte connecté |
| GET | `/plans` | sans compte |
| GET | `/platform` | sans compte |

### Connexion et mot de passe

| Méthode | Adresse | Accès |
|---|---|---|
| POST | `/auth/forgot-password` | sans compte |
| POST | `/auth/login` | sans compte |
| POST | `/auth/logout` | compte connecté |
| POST | `/auth/register` | sans compte |
| POST | `/auth/resend-verification` | compte connecté |
| POST | `/auth/reset-password` | sans compte |
| GET | `/auth/verify-email/{id}` | sans compte |

### Profil, préférences, double authentification

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/user` | compte connecté |
| PUT | `/user` | compte connecté |
| PUT | `/user/password` | compte connecté |
| PUT | `/user/preferences` | membre de l’espace |
| GET | `/user/settings` | membre de l’espace |
| PUT | `/user/settings` | membre de l’espace |
| POST | `/user/two-factor` | compte connecté |
| DELETE | `/user/two-factor` | compte connecté |
| POST | `/user/two-factor/confirm` | compte connecté |

### Espaces de travail

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/workspaces` | compte connecté |
| POST | `/workspaces` | compte connecté |
| GET | `/workspaces/{workspace}` | membre de l’espace |
| PUT | `/workspaces/{workspace}` | `manage_workspace` |
| DELETE | `/workspaces/{workspace}` | propriétaire de l’espace |
| GET | `/workspaces/{workspace}/activity` | `view_audit_logs` |
| GET | `/workspaces/{workspace}/dashboard` | `view_dashboard` |
| POST | `/workspaces/{workspace}/switch` | membre de l’espace |

## Espace de travail

Chaque adresse ci-dessous commence par `/workspaces/{workspace}`.

### Équipe

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/invitations` | `manage_users` |
| POST | `/invitations` | `manage_users` |
| GET | `/invitations/{invitation}` | `manage_users` |
| DELETE | `/invitations/{invitation}` | `manage_users` |
| POST | `/invitations/{invitation}/resend` | `manage_users` |
| GET | `/members` | `view_users` |
| POST | `/members` | `manage_users` |
| GET | `/members/{member}` | `view_users` |
| PUT | `/members/{member}` | `manage_users` |
| DELETE | `/members/{member}` | `manage_users` |
| GET | `/permissions` | `view_roles` |
| GET | `/roles` | `view_roles` ou `manage_users` |
| POST | `/roles` | `manage_roles` |
| GET | `/roles/{role}` | `view_roles` |
| PUT | `/roles/{role}` | `manage_roles` |
| DELETE | `/roles/{role}` | `manage_roles` |
| GET | `/support-accesses` | `manage_workspace` |
| PUT | `/support-accesses/{access}` | `manage_workspace` |

### Abonnement

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/payments` | `view_subscription` |
| POST | `/payments` | `manage_subscription` |
| DELETE | `/payments/{payment}` | `manage_subscription` |
| GET | `/payments/{payment}/proof` | `view_subscription` |
| POST | `/payments/{payment}/proof` | `manage_subscription` |
| GET | `/subscription` | `view_subscription` |
| POST | `/subscription/downgrade` | `manage_subscription` |
| POST | `/subscription/reactivate` | `manage_subscription` |
| POST | `/subscription/upgrade` | `manage_subscription` |

### Références

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/categories` | `view_products` |
| POST | `/categories` | `edit_products` |
| PUT | `/categories/{category}` | `edit_products` |
| DELETE | `/categories/{category}` | `edit_products` |
| GET | `/currencies` | membre de l’espace |
| POST | `/currencies` | `manage_currencies` |
| PUT | `/currencies/{currency}` | `manage_currencies` |
| DELETE | `/currencies/{currency}` | `manage_currencies` |
| GET | `/expense-categories` | `view_expenses` ou `manage_expense_categories` |
| POST | `/expense-categories` | `manage_expense_categories` |
| PUT | `/expense-categories/{expenseCategory}` | `manage_expense_categories` |
| DELETE | `/expense-categories/{expenseCategory}` | `manage_expense_categories` |
| GET | `/payment-methods` | membre de l’espace |
| POST | `/payment-methods` | `manage_purchase_payments` |
| PUT | `/payment-methods/{paymentMethod}` | `manage_purchase_payments` |
| DELETE | `/payment-methods/{paymentMethod}` | `manage_purchase_payments` |
| GET | `/units` | membre de l’espace |
| POST | `/units` | `manage_units` |
| PUT | `/units/{unit}` | `manage_units` |
| DELETE | `/units/{unit}` | `manage_units` |
| GET | `/warehouses` | `view_inventory` ou `receive_purchases` |
| POST | `/warehouses` | `manage_warehouses` |
| PUT | `/warehouses/{warehouse}` | `manage_warehouses` |
| DELETE | `/warehouses/{warehouse}` | `manage_warehouses` |

### Fournisseurs, produits et prix

| Méthode | Adresse | Accès |
|---|---|---|
| PUT | `/price-settings` | `manage_landed_costs` |
| GET | `/prices` | `manage_landed_costs` |
| GET | `/products` | `view_products` |
| POST | `/products` | `create_products` |
| GET | `/products/options` | `view_products` ou `create_purchases` ou `edit_purchases` ou `create_sales` ou `edit_sales` |
| GET | `/products/{product}` | `view_products` |
| PUT | `/products/{product}` | `edit_products` |
| DELETE | `/products/{product}` | `delete_products` |
| POST | `/products/{product}/cost-preview` | `view_products` |
| GET | `/products/{product}/images` | `view_products` ou `manage_listings` |
| POST | `/products/{product}/images` | `edit_products` ou `manage_listings` |
| PUT | `/products/{product}/images` | `edit_products` ou `manage_listings` |
| DELETE | `/products/{product}/images/{image}` | `edit_products` ou `manage_listings` |
| GET | `/products/{product}/listing` | `manage_listings` |
| GET | `/products/{product}/prices` | `manage_landed_costs` |
| PUT | `/products/{product}/prices` | `manage_landed_costs` |
| GET | `/products/{product}/purchases` | `view_purchases` |
| GET | `/products/{product}/sales` | `view_sales` |
| GET | `/suppliers` | `view_suppliers` |
| POST | `/suppliers` | `create_suppliers` |
| GET | `/suppliers/options` | `view_suppliers` |
| GET | `/suppliers/{supplier}` | `view_suppliers` |
| PUT | `/suppliers/{supplier}` | `edit_suppliers` |
| DELETE | `/suppliers/{supplier}` | `delete_suppliers` |

### Taux et change

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/currency-exchanges` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| POST | `/currency-exchanges` | `manage_exchange_rates` |
| GET | `/currency-exchanges/summary` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| GET | `/currency-exchanges/{currencyExchange}` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| PUT | `/currency-exchanges/{currencyExchange}` | `manage_exchange_rates` |
| POST | `/currency-exchanges/{currencyExchange}/cancel` | `manage_exchange_rates` |
| GET | `/exchange-rates` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| POST | `/exchange-rates` | `manage_exchange_rates` |
| GET | `/exchange-rates/convert` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| GET | `/exchange-rates/current` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| GET | `/exchange-rates/suggest` | `manage_exchange_rates` ou `view_purchases` ou `view_expenses` |
| DELETE | `/exchange-rates/{exchangeRate}` | `manage_exchange_rates` |

### Voyages, achats et dépenses

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/expenses` | `view_expenses` |
| POST | `/expenses` | `create_expenses` |
| POST | `/expenses/allocation-preview` | `allocate_expenses` |
| GET | `/expenses/{expense}` | `view_expenses` |
| PUT | `/expenses/{expense}` | `edit_expenses` |
| DELETE | `/expenses/{expense}` | `delete_expenses` |
| PUT | `/expenses/{expense}/allocation` | `allocate_expenses` |
| PUT | `/expenses/{expense}/approve` | `approve_expenses` |
| PUT | `/expenses/{expense}/cancel` | `approve_expenses` |
| PUT | `/expenses/{expense}/reject` | `approve_expenses` |
| GET | `/expenses/{record}/documents` | `view_expenses` |
| POST | `/expenses/{record}/documents` | `edit_expenses` |
| DELETE | `/expenses/{record}/documents/{document}` | `edit_expenses` |
| GET | `/expenses/{record}/documents/{document}/file` | `view_expenses` |
| GET | `/purchases` | `view_purchases` |
| POST | `/purchases` | `create_purchases` |
| GET | `/purchases/{purchase}` | `view_purchases` |
| PUT | `/purchases/{purchase}` | `edit_purchases` |
| DELETE | `/purchases/{purchase}` | `delete_purchases` |
| GET | `/purchases/{purchase}/items/{item}/landed-costs` | `manage_landed_costs` |
| GET | `/purchases/{purchase}/landed-cost` | `manage_landed_costs` |
| POST | `/purchases/{purchase}/payments` | `manage_purchase_payments` |
| POST | `/purchases/{purchase}/payments/{payment}/cancel` | `manage_purchase_payments` |
| GET | `/purchases/{purchase}/receptions` | `view_purchases` |
| POST | `/purchases/{purchase}/receptions` | `receive_purchases` |
| POST | `/purchases/{purchase}/receptions/{reception}/cancel` | `edit_purchases` |
| PUT | `/purchases/{purchase}/status` | `edit_purchases` ou `receive_purchases` |
| GET | `/purchases/{record}/documents` | `view_purchases` |
| POST | `/purchases/{record}/documents` | `edit_purchases` |
| DELETE | `/purchases/{record}/documents/{document}` | `edit_purchases` |
| GET | `/purchases/{record}/documents/{document}/file` | `view_purchases` |
| GET | `/trips` | `view_trips` |
| POST | `/trips` | `create_trips` |
| GET | `/trips/options` | `view_trips` |
| GET | `/trips/{record}/documents` | `view_trips` |
| POST | `/trips/{record}/documents` | `edit_trips` |
| DELETE | `/trips/{record}/documents/{document}` | `edit_trips` |
| GET | `/trips/{record}/documents/{document}/file` | `view_trips` |
| GET | `/trips/{trip}` | `view_trips` |
| PUT | `/trips/{trip}` | `edit_trips` |
| DELETE | `/trips/{trip}` | `delete_trips` |
| GET | `/trips/{trip}/landed-cost` | `manage_landed_costs` |
| PUT | `/trips/{trip}/status` | `edit_trips` |
| GET | `/trips/{trip}/summary` | `view_trips` |

### Stock

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/inventory/adjustments` | `view_inventory` |
| POST | `/inventory/adjustments` | `manage_stock_movements` |
| GET | `/inventory/adjustments/{adjustment}` | `view_inventory` |
| GET | `/inventory/batches` | `view_inventory` |
| GET | `/inventory/low-stock` | `view_low_stock_alerts` |
| GET | `/inventory/movements` | `view_inventory` |
| GET | `/inventory/stock` | `view_inventory` |
| GET | `/inventory/stock/{product}` | `view_inventory` |
| GET | `/inventory/transfers` | `view_inventory` |
| POST | `/inventory/transfers` | `manage_stock_movements` |
| GET | `/inventory/transfers/{transfer}` | `view_inventory` |
| PUT | `/inventory/transfers/{transfer}/cancel` | `manage_stock_movements` |
| PUT | `/inventory/transfers/{transfer}/receive` | `manage_stock_movements` |
| GET | `/inventory/valuation` | `view_inventory` |

### Clients, ventes et factures

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/customers` | `manage_customers` ou `view_sales` |
| POST | `/customers` | `manage_customers` |
| GET | `/customers/options` | `manage_customers` ou `view_sales` |
| GET | `/customers/receivables` | `manage_customers` ou `view_sales` |
| GET | `/customers/{customer}` | `manage_customers` ou `view_sales` |
| PUT | `/customers/{customer}` | `manage_customers` |
| DELETE | `/customers/{customer}` | `manage_customers` |
| GET | `/invoice-settings` | `manage_workspace` ou `manage_invoices` |
| PUT | `/invoice-settings` | `manage_workspace` |
| GET | `/invoice-settings/logo` | `manage_workspace` ou `manage_invoices` |
| POST | `/invoice-settings/logo` | `manage_workspace` |
| DELETE | `/invoice-settings/logo` | `manage_workspace` |
| GET | `/invoices` | `view_sales` ou `manage_invoices` |
| POST | `/invoices` | `manage_invoices` |
| GET | `/invoices/{invoice}` | `view_sales` ou `manage_invoices` |
| POST | `/invoices/{invoice}/cancel` | `manage_invoices` |
| GET | `/invoices/{invoice}/pdf` | `view_sales` ou `manage_invoices` |
| POST | `/invoices/{invoice}/send` | `manage_invoices` |
| GET | `/sales` | `view_sales` |
| POST | `/sales` | `create_sales` |
| GET | `/sales/hint` | `create_sales` ou `edit_sales` |
| GET | `/sales/{sale}` | `view_sales` |
| PUT | `/sales/{sale}` | `edit_sales` |
| DELETE | `/sales/{sale}` | `delete_sales` |
| GET | `/sales/{sale}/documents/{kind}` | `view_sales` ou `manage_invoices` |
| POST | `/sales/{sale}/payments` | `manage_sale_payments` |
| POST | `/sales/{sale}/payments/{payment}/cancel` | `manage_sale_payments` |
| POST | `/sales/{sale}/returns` | `manage_returns` |
| POST | `/sales/{sale}/returns/{return}/cancel` | `manage_returns` |
| PUT | `/sales/{sale}/status` | `create_sales` ou `edit_sales` |

### Boutique en ligne

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/store` | `manage_store` ou `manage_listings` ou `view_market_orders` |
| PUT | `/store` | `manage_store` |
| POST | `/store/images/{place}` | `manage_store` |
| DELETE | `/store/images/{place}` | `manage_store` |
| GET | `/store/listings` | `manage_listings` |
| POST | `/store/listings` | `manage_listings` |
| GET | `/store/listings/candidates` | `manage_listings` |
| GET | `/store/listings/{listing}` | `manage_listings` |
| PUT | `/store/listings/{listing}` | `manage_listings` |
| DELETE | `/store/listings/{listing}` | `manage_listings` |
| PUT | `/store/listings/{listing}/status` | `manage_listings` |
| GET | `/store/orders` | `view_market_orders` |
| GET | `/store/orders/{order}` | `view_market_orders` |
| POST | `/store/orders/{order}/claim/messages` | `manage_market_orders` |
| PUT | `/store/orders/{order}/parcel` | `manage_market_orders` |
| PUT | `/store/orders/{order}/status` | `manage_market_orders` |
| PUT | `/store/rates` | `manage_store` |
| PUT | `/store/status` | `manage_store` |

### Rentabilité et rapports

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/profitability` | `manage_landed_costs` |
| GET | `/profitability/products` | `manage_landed_costs` |
| GET | `/profitability/trips` | `manage_landed_costs` |
| GET | `/profitability/trips/{trip}` | `manage_landed_costs` |
| GET | `/reports` | `view_reports` |
| GET | `/reports/export` | `view_reports` |
| GET | `/reports/{report}` | `view_reports` |
| GET | `/reports/{report}/export` | `view_reports` |

### Assistant et notifications

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/assistant` | `use_ai_extraction` ou `use_voice_assistant` ou `view_ai_usage` |
| POST | `/assistant/document` | `use_ai_extraction` |
| POST | `/assistant/text` | `use_ai_extraction` ou `use_voice_assistant` |
| GET | `/assistant/usage` | `view_ai_usage` |
| GET | `/notifications` | membre de l’espace |
| GET | `/notifications/count` | membre de l’espace |
| GET | `/notifications/preferences` | membre de l’espace |
| PUT | `/notifications/preferences` | membre de l’espace |
| PUT | `/notifications/read` | membre de l’espace |
| PUT | `/notifications/{notification}/read` | membre de l’espace |

## Caba Market

Une adresse « sans compte » ne lit que ce que les boutiques ont publié. Les adresses d’une commande demandent la clé de son lien (`X-Order-Key`) ou le compte de l’acheteur.

### Vitrine et commandes

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/market` | sans compte |
| GET | `/market/account/addresses` | compte connecté |
| POST | `/market/account/addresses` | compte connecté |
| PUT | `/market/account/addresses/{address}` | compte connecté |
| DELETE | `/market/account/addresses/{address}` | compte connecté |
| GET | `/market/account/orders` | compte connecté |
| PUT | `/market/account/orders/{number}` | compte connecté |
| POST | `/market/cart` | sans compte |
| GET | `/market/home` | sans compte |
| GET | `/market/listings` | sans compte |
| GET | `/market/listings/{slug}` | sans compte |
| POST | `/market/orders` | sans compte |
| POST | `/market/orders/find` | sans compte |
| GET | `/market/orders/{number}` | sans compte |
| POST | `/market/orders/{number}/cancel` | sans compte |
| POST | `/market/orders/{number}/claim` | sans compte |
| POST | `/market/orders/{number}/claim/messages` | sans compte |
| POST | `/market/orders/{number}/claim/settle` | sans compte |
| POST | `/market/reports` | sans compte |
| GET | `/market/stores` | sans compte |
| GET | `/market/stores/{slug}` | sans compte |

## Administration de la plateforme

Réservée à un `SuperAdmin`, avec la double authentification.

### Plateforme

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/admin/announcements` | SuperAdmin |
| POST | `/admin/announcements` | SuperAdmin |
| PUT | `/admin/announcements/{announcement}` | SuperAdmin |
| DELETE | `/admin/announcements/{announcement}` | SuperAdmin |
| GET | `/admin/logs` | SuperAdmin |
| GET | `/admin/overview` | SuperAdmin |
| GET | `/admin/payments` | SuperAdmin |
| GET | `/admin/payments/revenue` | SuperAdmin |
| PUT | `/admin/payments/{payment}/approve` | SuperAdmin |
| GET | `/admin/payments/{payment}/proof` | SuperAdmin |
| PUT | `/admin/payments/{payment}/reject` | SuperAdmin |
| GET | `/admin/plans` | SuperAdmin |
| PUT | `/admin/plans/{plan}` | SuperAdmin |
| GET | `/admin/settings` | SuperAdmin |
| PUT | `/admin/settings` | SuperAdmin |
| GET | `/admin/subscriptions` | SuperAdmin |
| PUT | `/admin/subscriptions/{subscription}` | SuperAdmin |
| GET | `/admin/system` | SuperAdmin |
| POST | `/admin/system/failed-jobs/{job}/retry` | SuperAdmin |
| GET | `/admin/users` | SuperAdmin |
| GET | `/admin/users/{user}` | SuperAdmin |
| POST | `/admin/users/{user}/password-link` | SuperAdmin |
| DELETE | `/admin/users/{user}/sessions` | SuperAdmin |
| PUT | `/admin/users/{user}/status` | SuperAdmin |
| DELETE | `/admin/users/{user}/two-factor` | SuperAdmin |
| POST | `/admin/users/{user}/verification` | SuperAdmin |
| GET | `/admin/workspaces` | SuperAdmin |
| GET | `/admin/workspaces/{workspace}` | SuperAdmin |
| PUT | `/admin/workspaces/{workspace}/status` | SuperAdmin |
| GET | `/admin/workspaces/{workspace}/support` | SuperAdmin |
| POST | `/admin/workspaces/{workspace}/support` | SuperAdmin |
| DELETE | `/admin/workspaces/{workspace}/support` | SuperAdmin |

### Caba Market

| Méthode | Adresse | Accès |
|---|---|---|
| GET | `/admin/market` | SuperAdmin |
| GET | `/admin/market/cases` | SuperAdmin |
| GET | `/admin/market/cases/{case}` | SuperAdmin |
| POST | `/admin/market/cases/{case}/messages` | SuperAdmin |
| PUT | `/admin/market/cases/{case}/status` | SuperAdmin |
| GET | `/admin/market/categories` | SuperAdmin |
| POST | `/admin/market/categories` | SuperAdmin |
| PUT | `/admin/market/categories/order` | SuperAdmin |
| PUT | `/admin/market/categories/{category}` | SuperAdmin |
| DELETE | `/admin/market/categories/{category}` | SuperAdmin |
| GET | `/admin/market/listings` | SuperAdmin |
| GET | `/admin/market/listings/{listing}` | SuperAdmin |
| PUT | `/admin/market/listings/{listing}/status` | SuperAdmin |
| GET | `/admin/market/orders` | SuperAdmin |
| GET | `/admin/market/stores` | SuperAdmin |
| GET | `/admin/market/stores/{store}` | SuperAdmin |
| PUT | `/admin/market/stores/{store}/status` | SuperAdmin |
