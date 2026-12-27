# 4. Audit de la base de données

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Conclusion.** Le schéma est une bonne base. Les 63 migrations passent sur un PostgreSQL 16 vide et créent 61 tables [E]. Plusieurs défauts doivent être corrigés **avant** les modules métier. C'est le bon moment : la base réelle est presque vide.

## État de la base réelle (lectures seules) [E]

| Donnée | Lignes |
|---|---|
| Rôles | 5 |
| Permissions, devises, plans, utilisateurs | 0 |

Les statistiques PostgreSQL montrent 207 insertions de permissions (3 × 69), 0 ligne vivante et 485 transactions annulées. C'est compatible avec un `migrate:fresh` suivi de tests lancés sur cette base. **C'est une déduction, pas une preuve.**

## Points solides

- Clés UUID, montants en `decimal(18,6)`, taux en `decimal(18,8)`.
- Clés étrangères et index largement présents.
- Les 11 seeders passent sur une base vide : 69 permissions, 4 plans (0, 990, 1 990 et 3 990 DZD).

## Défauts

### DB-01 : les codes sont uniques pour toute la plateforme (High) [E]
- **Description** : `code` est unique globalement, en plus de l'unicité par espace. Deux clients ne peuvent pas avoir chacun un voyage `TRIP-001`.
- **Fichiers** : migrations suppliers, products, product_variants, trips, purchases, expenses, warehouses, inventory_adjustments, inventory_transfers, customers, sales ; ainsi que `barcode`, `invoices.number`, `expense_categories.slug`
- **Conséquence** : erreur pour le second client, qui apprend au passage que le code existe ailleurs.
- **Correction** : nouvelle migration qui retire les contraintes globales et garde `(workspace_id, code)`.
- **Dépendances** : à faire avant les modules métier.

### DB-02 : colonnes de type mal déclarées (High) [E]
- **Description** : `documents.related_type` et `voice_sessions.result_entity_type` sont en `uuid` alors qu'elles doivent contenir `purchase`, `expense`, etc.
- **Fichiers** : `2026_12_09_153344_create_documents_table.php:26`, `2026_12_09_153246_create_voice_sessions_table.php:28`
- **Conséquence** : aucun document ne peut être rattaché à un achat.
- **Correction** : passer les colonnes en `string`.
- **Dépendances** : aucune.

### DB-03 : le taux de change appliqué n'est pas conservé (High) [L]
- **Description** : les opérations pointent vers un taux, avec `set null` à la suppression, sans copie de la valeur utilisée.
- **Fichiers** : migrations purchases, expenses, sales, exchange_rates
- **Conséquence** : un coût de revient passé peut changer, ou devenir impossible à justifier.
- **Correction** : enregistrer le taux et le montant en DZD sur chaque opération.
- **Dépendances** : avant le moteur financier.

### DB-04 : le conditionnement par produit n'est pas modélisé (High) [L]
- **Description** : `unit_conversions` est générale, alors que « 1 carton = 40 pièces » dépend du produit.
- **Fichier** : `2026_12_09_152228_create_unit_conversions_table.php`
- **Conséquence** : l'exemple de référence (10 cartons × 40 pièces pour 100 EUR) n'est pas représentable proprement.
- **Correction** : ajouter `product_id` à la conversion, ou créer une table de conditionnements par produit.
- **Dépendances** : avant les achats.

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| DB-05 | High | Tables enfants sans `workspace_id` : purchase_items, sale_items, expense_allocations, product_variants, paiements, etc. [L] | migrations concernées | Filtrage impossible sans jointure, fuite facile | Ajouter la colonne, ou passer toujours par le parent | SEC-02 |
| DB-06 | High | Tables absentes : `failed_jobs`, `jobs`, `notifications` [E] | `database/migrations/` | Causes d'échec invisibles | Ajouter les migrations | aucune |
| DB-07 | High | `subscriptions` sans `deleted_at` [E] | migration subscriptions | Voir BE-04 | Ajouter la colonne | aucune |
| DB-08 | Medium | Second `db:seed` en échec dans `RoleSeeder` [E], qui réécrit l'`id` des rôles à chaque passage [L] | `database/seeders/RoleSeeder.php` | Impossible de rejouer les données de référence | Ne fixer l'`id` qu'à la création | aucune |
| DB-09 | Medium | AED absente ; devises présentes : DZD, USD, EUR, CNY, TRY, GBP, SAR [E] | `CurrencySeeder.php` | Besoin non couvert | Ajouter AED | aucune |
| DB-10 | Medium | Pas de table catégories, marques, tarifs, carnet de change, retours [L] | `database/migrations/` | Colonnes sans clé étrangère (`category_id`, `brand_id`, `price_list_id`) | Créer avec chaque module | modules |
| DB-11 | Medium | Ajustements et transferts de stock sans lignes de détail [L] | migrations inventory_* | Un seul article possible, ou information perdue | Ajouter les tables de lignes | module stock |
| DB-12 | Medium | Un seul taux `transaction` par jour et par paire [L] | `2026_12_09_152110_create_exchange_rates_table.php:32` | Deux changes le même jour refusés | Exclure ce type de la contrainte | DB-03 |
| DB-13 | Medium | Aucune contrainte `CHECK` [L] | toutes | Quantités ou montants négatifs acceptés | Ajouter sur les colonnes sensibles | aucune |
| DB-14 | Medium | Coût de revient stocké à deux endroits [L] | `landed_costs`, `purchase_items` | Valeurs divergentes | Choisir une seule source | moteur financier |
| DB-15 | Medium | `workspace_id` nul dans des clés uniques : doublons globaux possibles [L] | roles, units, exchange_rates | Rôles système en double | Index unique partiel | aucune |
| DB-16 | Medium | `activity_log` sans colonne `event`, et `batch_uuid` en JSON [L] | migration activity_log | Journal d'audit incompatible avec le paquet | Aligner sur le paquet | aucune |

## Méthode recommandée

Ajouter des migrations correctives, sans réécrire les 63 existantes. Appliquer d'abord sur une base jetable, puis sur la base réelle après sauvegarde et accord.
