<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Spatie\Permission\PermissionRegistrar;
use Illuminate\Support\Str;

class PermissionSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $permissions = [
            // Workspace & User Management
            ['name' => 'manage_workspace', 'group' => 'settings', 'description' => 'Manage workspace settings', 'is_system' => true],
            ['name' => 'view_workspace', 'group' => 'settings', 'description' => 'View workspace details', 'is_system' => true],
            ['name' => 'manage_users', 'group' => 'users', 'description' => 'Invite, remove, and manage workspace members', 'is_system' => true],
            ['name' => 'view_users', 'group' => 'users', 'description' => 'View workspace members', 'is_system' => true],
            ['name' => 'manage_roles', 'group' => 'users', 'description' => 'Create and assign roles', 'is_system' => true],
            ['name' => 'view_roles', 'group' => 'users', 'description' => 'View roles and permissions', 'is_system' => true],

            // Subscription & Billing
            ['name' => 'manage_subscription', 'group' => 'billing', 'description' => 'Upgrade/downgrade plans, manage billing', 'is_system' => true],
            ['name' => 'view_subscription', 'group' => 'billing', 'description' => 'View current plan and usage', 'is_system' => true],
            ['name' => 'manage_payments', 'group' => 'billing', 'description' => 'Upload payment proofs, view payment history', 'is_system' => true],
            ['name' => 'view_payments', 'group' => 'billing', 'description' => 'View payment history', 'is_system' => true],

            // Trips
            ['name' => 'create_trips', 'group' => 'trips', 'description' => 'Create new trips', 'is_system' => true],
            ['name' => 'view_trips', 'group' => 'trips', 'description' => 'View trips', 'is_system' => true],
            ['name' => 'edit_trips', 'group' => 'trips', 'description' => 'Edit trips', 'is_system' => true],
            ['name' => 'delete_trips', 'group' => 'trips', 'description' => 'Delete trips', 'is_system' => true],
            ['name' => 'approve_trips', 'group' => 'trips', 'description' => 'Approve/reject trips', 'is_system' => true],
            ['name' => 'manage_trip_budgets', 'group' => 'trips', 'description' => 'Manage trip budgets', 'is_system' => true],

            // Suppliers
            ['name' => 'create_suppliers', 'group' => 'suppliers', 'description' => 'Create new suppliers', 'is_system' => true],
            ['name' => 'view_suppliers', 'group' => 'suppliers', 'description' => 'View suppliers', 'is_system' => true],
            ['name' => 'edit_suppliers', 'group' => 'suppliers', 'description' => 'Edit suppliers', 'is_system' => true],
            ['name' => 'delete_suppliers', 'group' => 'suppliers', 'description' => 'Delete suppliers', 'is_system' => true],

            // Products
            ['name' => 'create_products', 'group' => 'products', 'description' => 'Create new products', 'is_system' => true],
            ['name' => 'view_products', 'group' => 'products', 'description' => 'View products', 'is_system' => true],
            ['name' => 'edit_products', 'group' => 'products', 'description' => 'Edit products', 'is_system' => true],
            ['name' => 'delete_products', 'group' => 'products', 'description' => 'Delete products', 'is_system' => true],
            ['name' => 'manage_product_variants', 'group' => 'products', 'description' => 'Manage product variants', 'is_system' => true],
            ['name' => 'manage_units', 'group' => 'products', 'description' => 'Manage units and conversions', 'is_system' => true],

            // Purchases
            ['name' => 'create_purchases', 'group' => 'purchases', 'description' => 'Create new purchases', 'is_system' => true],
            ['name' => 'view_purchases', 'group' => 'purchases', 'description' => 'View purchases', 'is_system' => true],
            ['name' => 'edit_purchases', 'group' => 'purchases', 'description' => 'Edit purchases', 'is_system' => true],
            ['name' => 'delete_purchases', 'group' => 'purchases', 'description' => 'Delete purchases', 'is_system' => true],
            ['name' => 'receive_purchases', 'group' => 'purchases', 'description' => 'Mark purchases as received', 'is_system' => true],
            ['name' => 'manage_purchase_payments', 'group' => 'purchases', 'description' => 'Manage purchase payments', 'is_system' => true],

            // Expenses
            ['name' => 'create_expenses', 'group' => 'expenses', 'description' => 'Create new expenses', 'is_system' => true],
            ['name' => 'view_expenses', 'group' => 'expenses', 'description' => 'View expenses', 'is_system' => true],
            ['name' => 'edit_expenses', 'group' => 'expenses', 'description' => 'Edit expenses', 'is_system' => true],
            ['name' => 'delete_expenses', 'group' => 'expenses', 'description' => 'Delete expenses', 'is_system' => true],
            ['name' => 'approve_expenses', 'group' => 'expenses', 'description' => 'Approve/reject expenses', 'is_system' => true],
            ['name' => 'allocate_expenses', 'group' => 'expenses', 'description' => 'Allocate expenses to trips/purchases', 'is_system' => true],
            ['name' => 'manage_expense_categories', 'group' => 'expenses', 'description' => 'Manage expense categories', 'is_system' => true],

            // Inventory
            ['name' => 'view_inventory', 'group' => 'inventory', 'description' => 'View inventory levels', 'is_system' => true],
            ['name' => 'manage_warehouses', 'group' => 'inventory', 'description' => 'Manage warehouses', 'is_system' => true],
            ['name' => 'manage_stock_movements', 'group' => 'inventory', 'description' => 'Create stock adjustments, transfers', 'is_system' => true],
            ['name' => 'manage_inventory_batches', 'group' => 'inventory', 'description' => 'Manage inventory batches (FIFO/WAC)', 'is_system' => true],
            ['name' => 'view_low_stock_alerts', 'group' => 'inventory', 'description' => 'View low stock alerts', 'is_system' => true],

            // Sales
            ['name' => 'create_sales', 'group' => 'sales', 'description' => 'Create new sales', 'is_system' => true],
            ['name' => 'view_sales', 'group' => 'sales', 'description' => 'View sales', 'is_system' => true],
            ['name' => 'edit_sales', 'group' => 'sales', 'description' => 'Edit sales', 'is_system' => true],
            ['name' => 'delete_sales', 'group' => 'sales', 'description' => 'Delete sales', 'is_system' => true],
            ['name' => 'manage_customers', 'group' => 'sales', 'description' => 'Manage customers', 'is_system' => true],
            ['name' => 'manage_sale_payments', 'group' => 'sales', 'description' => 'Manage sale payments', 'is_system' => true],
            ['name' => 'manage_invoices', 'group' => 'sales', 'description' => 'Generate and manage invoices', 'is_system' => true],
            ['name' => 'manage_returns', 'group' => 'sales', 'description' => 'Handle returns and refunds', 'is_system' => true],

            // Caba Market
            ['name' => 'manage_store', 'group' => 'market', 'description' => 'Manage the online store', 'is_system' => true],
            ['name' => 'manage_listings', 'group' => 'market', 'description' => 'Publish products on Caba Market', 'is_system' => true],
            ['name' => 'view_market_orders', 'group' => 'market', 'description' => 'View Caba Market orders', 'is_system' => true],
            ['name' => 'manage_market_orders', 'group' => 'market', 'description' => 'Accept and process Caba Market orders', 'is_system' => true],

            // Financial
            ['name' => 'view_financial_reports', 'group' => 'financial', 'description' => 'View financial reports and dashboards', 'is_system' => true],
            ['name' => 'manage_landed_costs', 'group' => 'financial', 'description' => 'Calculate and manage landed costs', 'is_system' => true],
            ['name' => 'manage_price_suggestions', 'group' => 'financial', 'description' => 'Generate and manage price suggestions', 'is_system' => true],
            ['name' => 'manage_profitability', 'group' => 'financial', 'description' => 'View profitability snapshots', 'is_system' => true],
            ['name' => 'manage_currencies', 'group' => 'financial', 'description' => 'Manage currencies and exchange rates', 'is_system' => true],
            ['name' => 'manage_exchange_rates', 'group' => 'financial', 'description' => 'Manage exchange rates', 'is_system' => true],

            // AI & Voice
            ['name' => 'use_ai_extraction', 'group' => 'ai', 'description' => 'Use AI for document extraction', 'is_system' => true],
            ['name' => 'use_voice_assistant', 'group' => 'ai', 'description' => 'Use voice assistant', 'is_system' => true],
            ['name' => 'manage_ai_prompts', 'group' => 'ai', 'description' => 'Manage AI prompts', 'is_system' => true],
            ['name' => 'view_ai_usage', 'group' => 'ai', 'description' => 'View AI usage and quotas', 'is_system' => true],
            ['name' => 'manage_ocr', 'group' => 'ai', 'description' => 'Manage OCR documents', 'is_system' => true],

            // Reports & Analytics
            ['name' => 'view_dashboard', 'group' => 'reports', 'description' => 'View main dashboard', 'is_system' => true],
            ['name' => 'view_reports', 'group' => 'reports', 'description' => 'View detailed reports', 'is_system' => true],
            ['name' => 'export_reports', 'group' => 'reports', 'description' => 'Export reports to PDF/Excel', 'is_system' => true],

            // System Settings
            ['name' => 'manage_system_settings', 'group' => 'settings', 'description' => 'Manage system-wide settings', 'is_system' => true],
            ['name' => 'manage_integrations', 'group' => 'settings', 'description' => 'Manage API integrations and webhooks', 'is_system' => true],
            ['name' => 'view_audit_logs', 'group' => 'settings', 'description' => 'View audit logs', 'is_system' => true],
        ];

        foreach ($permissions as $permission) {
            $this->upsertReference(
                'permissions',
                ['name' => $permission['name'], 'guard_name' => 'web'],
                array_merge($permission, [
                    'id' => Str::uuid(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ])
            );
        }

        // Le cache des permissions vit 24 h : sans cela l'API ignorerait celles qui viennent d'etre creees
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}