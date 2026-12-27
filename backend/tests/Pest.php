<?php

// Set testing environment variables BEFORE loading the application
putenv('APP_ENV=testing');
putenv('DB_CONNECTION=sqlite');
putenv('DB_DATABASE=:memory:');
putenv('CACHE_DRIVER=array');
putenv('SESSION_DRIVER=array');
putenv('QUEUE_DRIVER=sync');
putenv('MAIL_DRIVER=log');

$_ENV['APP_ENV'] = 'testing';
$_ENV['DB_CONNECTION'] = 'sqlite';
$_ENV['DB_DATABASE'] = ':memory:';
$_ENV['CACHE_DRIVER'] = 'array';
$_ENV['SESSION_DRIVER'] = 'array';
$_ENV['QUEUE_DRIVER'] = 'sync';
$_ENV['MAIL_DRIVER'] = 'log';

echo "PEST.PHP LOADED\n";

$config = uses(\Tests\TestCase::class);

$config->beforeEach(function () {
    
    if (Schema::getConnection()->getDriverName() === 'sqlite') {
        DB::statement('PRAGMA foreign_keys = ON');
    }
    
    // Seed roles
    $roles = [
        ['name' => 'owner', 'guard_name' => 'web', 'description' => 'Full access', 'is_default' => true, 'is_system' => true, 'level' => 100],
        ['name' => 'admin', 'guard_name' => 'web', 'description' => 'Manage users', 'is_default' => true, 'is_system' => true, 'level' => 80],
        ['name' => 'manager', 'guard_name' => 'web', 'description' => 'Manage operations', 'is_default' => true, 'is_system' => true, 'level' => 60],
        ['name' => 'staff', 'guard_name' => 'web', 'description' => 'Basic operations', 'is_default' => true, 'is_system' => true, 'level' => 40],
        ['name' => 'accountant', 'guard_name' => 'web', 'description' => 'Financial access', 'is_default' => true, 'is_system' => true, 'level' => 50],
    ];

    foreach ($roles as $roleData) {
        \App\Models\Role::updateOrCreate(
            ['name' => $roleData['name'], 'guard_name' => $roleData['guard_name'], 'workspace_id' => null],
            array_merge($roleData, ['id' => \Illuminate\Support\Str::uuid(), 'created_at' => now(), 'updated_at' => now()])
        );
    }

    // Seed permissions (full list)
    $permissions = [
        ['name' => 'manage_workspace', 'guard_name' => 'web', 'group' => 'settings', 'description' => 'Manage workspace settings', 'is_system' => true],
        ['name' => 'view_workspace', 'guard_name' => 'web', 'group' => 'settings', 'description' => 'View workspace details', 'is_system' => true],
        ['name' => 'manage_users', 'guard_name' => 'web', 'group' => 'users', 'description' => 'Invite, remove, and manage workspace members', 'is_system' => true],
        ['name' => 'view_users', 'guard_name' => 'web', 'group' => 'users', 'description' => 'View workspace members', 'is_system' => true],
        ['name' => 'manage_roles', 'guard_name' => 'web', 'group' => 'users', 'description' => 'Create and assign roles', 'is_system' => true],
        ['name' => 'view_roles', 'guard_name' => 'web', 'group' => 'users', 'description' => 'View roles and permissions', 'is_system' => true],
        ['name' => 'manage_subscription', 'guard_name' => 'web', 'group' => 'billing', 'description' => 'Upgrade/downgrade plans, manage billing', 'is_system' => true],
        ['name' => 'view_subscription', 'guard_name' => 'web', 'group' => 'billing', 'description' => 'View current plan and usage', 'is_system' => true],
        ['name' => 'manage_payments', 'guard_name' => 'web', 'group' => 'billing', 'description' => 'Upload payment proofs, view payment history', 'is_system' => true],
        ['name' => 'view_payments', 'guard_name' => 'web', 'group' => 'billing', 'description' => 'View payment history', 'is_system' => true],
        ['name' => 'create_trips', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'Create new trips', 'is_system' => true],
        ['name' => 'view_trips', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'View trips', 'is_system' => true],
        ['name' => 'edit_trips', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'Edit trips', 'is_system' => true],
        ['name' => 'delete_trips', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'Delete trips', 'is_system' => true],
        ['name' => 'approve_trips', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'Approve/reject trips', 'is_system' => true],
        ['name' => 'manage_trip_budgets', 'guard_name' => 'web', 'group' => 'trips', 'description' => 'Manage trip budgets', 'is_system' => true],
        ['name' => 'create_suppliers', 'guard_name' => 'web', 'group' => 'suppliers', 'description' => 'Create new suppliers', 'is_system' => true],
        ['name' => 'view_suppliers', 'guard_name' => 'web', 'group' => 'suppliers', 'description' => 'View suppliers', 'is_system' => true],
        ['name' => 'edit_suppliers', 'guard_name' => 'web', 'group' => 'suppliers', 'description' => 'Edit suppliers', 'is_system' => true],
        ['name' => 'delete_suppliers', 'guard_name' => 'web', 'group' => 'suppliers', 'description' => 'Delete suppliers', 'is_system' => true],
        ['name' => 'create_products', 'guard_name' => 'web', 'group' => 'products', 'description' => 'Create new products', 'is_system' => true],
        ['name' => 'view_products', 'guard_name' => 'web', 'group' => 'products', 'description' => 'View products', 'is_system' => true],
        ['name' => 'edit_products', 'guard_name' => 'web', 'group' => 'products', 'description' => 'Edit products', 'is_system' => true],
        ['name' => 'delete_products', 'guard_name' => 'web', 'group' => 'products', 'description' => 'Delete products', 'is_system' => true],
        ['name' => 'manage_product_variants', 'guard_name' => 'web', 'group' => 'products', 'description' => 'Manage product variants', 'is_system' => true],
        ['name' => 'manage_units', 'guard_name' => 'web', 'group' => 'products', 'description' => 'Manage units and conversions', 'is_system' => true],
        ['name' => 'create_purchases', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'Create new purchases', 'is_system' => true],
        ['name' => 'view_purchases', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'View purchases', 'is_system' => true],
        ['name' => 'edit_purchases', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'Edit purchases', 'is_system' => true],
        ['name' => 'delete_purchases', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'Delete purchases', 'is_system' => true],
        ['name' => 'receive_purchases', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'Mark purchases as received', 'is_system' => true],
        ['name' => 'manage_purchase_payments', 'guard_name' => 'web', 'group' => 'purchases', 'description' => 'Manage purchase payments', 'is_system' => true],
        ['name' => 'create_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Create new expenses', 'is_system' => true],
        ['name' => 'view_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'View expenses', 'is_system' => true],
        ['name' => 'edit_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Edit expenses', 'is_system' => true],
        ['name' => 'delete_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Delete expenses', 'is_system' => true],
        ['name' => 'approve_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Approve/reject expenses', 'is_system' => true],
        ['name' => 'allocate_expenses', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Allocate expenses to trips/purchases', 'is_system' => true],
        ['name' => 'manage_expense_categories', 'guard_name' => 'web', 'group' => 'expenses', 'description' => 'Manage expense categories', 'is_system' => true],
        ['name' => 'view_inventory', 'guard_name' => 'web', 'group' => 'inventory', 'description' => 'View inventory levels', 'is_system' => true],
        ['name' => 'manage_warehouses', 'guard_name' => 'web', 'group' => 'inventory', 'description' => 'Manage warehouses', 'is_system' => true],
        ['name' => 'manage_stock_movements', 'guard_name' => 'web', 'group' => 'inventory', 'description' => 'Create stock adjustments, transfers', 'is_system' => true],
        ['name' => 'manage_inventory_batches', 'guard_name' => 'web', 'group' => 'inventory', 'description' => 'Manage inventory batches (FIFO/WAC)', 'is_system' => true],
        ['name' => 'view_low_stock_alerts', 'guard_name' => 'web', 'group' => 'inventory', 'description' => 'View low stock alerts', 'is_system' => true],
        ['name' => 'create_sales', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Create new sales', 'is_system' => true],
        ['name' => 'view_sales', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'View sales', 'is_system' => true],
        ['name' => 'edit_sales', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Edit sales', 'is_system' => true],
        ['name' => 'delete_sales', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Delete sales', 'is_system' => true],
        ['name' => 'manage_customers', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Manage customers', 'is_system' => true],
        ['name' => 'manage_sale_payments', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Manage sale payments', 'is_system' => true],
        ['name' => 'manage_invoices', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Generate and manage invoices', 'is_system' => true],
        ['name' => 'manage_returns', 'guard_name' => 'web', 'group' => 'sales', 'description' => 'Handle returns and refunds', 'is_system' => true],
        ['name' => 'view_financial_reports', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'View financial reports and dashboards', 'is_system' => true],
        ['name' => 'manage_landed_costs', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'Calculate and manage landed costs', 'is_system' => true],
        ['name' => 'manage_price_suggestions', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'Generate and manage price suggestions', 'is_system' => true],
        ['name' => 'manage_profitability', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'View profitability snapshots', 'is_system' => true],
        ['name' => 'manage_currencies', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'Manage currencies and exchange rates', 'is_system' => true],
        ['name' => 'manage_exchange_rates', 'guard_name' => 'web', 'group' => 'financial', 'description' => 'Manage exchange rates', 'is_system' => true],
        ['name' => 'use_ai_extraction', 'guard_name' => 'web', 'group' => 'ai', 'description' => 'Use AI for document extraction', 'is_system' => true],
        ['name' => 'use_voice_assistant', 'guard_name' => 'web', 'group' => 'ai', 'description' => 'Use voice assistant', 'is_system' => true],
        ['name' => 'manage_ai_prompts', 'guard_name' => 'web', 'group' => 'ai', 'description' => 'Manage AI prompts', 'is_system' => true],
        ['name' => 'view_ai_usage', 'guard_name' => 'web', 'group' => 'ai', 'description' => 'View AI usage and quotas', 'is_system' => true],
        ['name' => 'manage_ocr', 'guard_name' => 'web', 'group' => 'ai', 'description' => 'Manage OCR documents', 'is_system' => true],
        ['name' => 'view_dashboard', 'guard_name' => 'web', 'group' => 'reports', 'description' => 'View main dashboard', 'is_system' => true],
        ['name' => 'view_reports', 'guard_name' => 'web', 'group' => 'reports', 'description' => 'View detailed reports', 'is_system' => true],
        ['name' => 'export_reports', 'guard_name' => 'web', 'group' => 'reports', 'description' => 'Export reports to PDF/Excel', 'is_system' => true],
        ['name' => 'manage_system_settings', 'guard_name' => 'web', 'group' => 'settings', 'description' => 'Manage system-wide settings', 'is_system' => true],
        ['name' => 'manage_integrations', 'guard_name' => 'web', 'group' => 'settings', 'description' => 'Manage API integrations and webhooks', 'is_system' => true],
        ['name' => 'view_audit_logs', 'guard_name' => 'web', 'group' => 'settings', 'description' => 'View audit logs', 'is_system' => true],
    ];

    foreach ($permissions as $permData) {
        \App\Models\Permission::updateOrCreate(
            ['name' => $permData['name'], 'guard_name' => $permData['guard_name']],
            array_merge($permData, ['id' => \Illuminate\Support\Str::uuid(), 'created_at' => now(), 'updated_at' => now()])
        );
    }

    // Assign permissions to roles
    $owner = \App\Models\Role::where('name', 'owner')->whereNull('workspace_id')->first();
    $admin = \App\Models\Role::where('name', 'admin')->whereNull('workspace_id')->first();
    $manager = \App\Models\Role::where('name', 'manager')->whereNull('workspace_id')->first();
    $staff = \App\Models\Role::where('name', 'staff')->whereNull('workspace_id')->first();
    $accountant = \App\Models\Role::where('name', 'accountant')->whereNull('workspace_id')->first();

    if ($owner) {
        $allPermissionIds = \App\Models\Permission::where('guard_name', 'web')->pluck('id')->toArray();
        $owner->permissions()->sync($allPermissionIds);
    }
    if ($admin) {
        $adminPermissions = \App\Models\Permission::where('guard_name', 'web')->where('name', '!=', 'manage_subscription')->pluck('id')->toArray();
        $admin->permissions()->sync($adminPermissions);
    }
    if ($manager) {
        $managerPermissions = [
            'view_workspace', 'view_users', 'view_roles', 'view_subscription', 'view_payments',
            'create_trips', 'view_trips', 'edit_trips', 'manage_trip_budgets',
            'create_suppliers', 'view_suppliers', 'edit_suppliers',
            'create_products', 'view_products', 'edit_products', 'manage_product_variants', 'manage_units',
            'create_purchases', 'view_purchases', 'edit_purchases', 'receive_purchases', 'manage_purchase_payments',
            'create_expenses', 'view_expenses', 'edit_expenses', 'allocate_expenses', 'manage_expense_categories',
            'view_inventory', 'manage_warehouses', 'manage_stock_movements', 'manage_inventory_batches', 'view_low_stock_alerts',
            'create_sales', 'view_sales', 'edit_sales', 'manage_customers', 'manage_sale_payments', 'manage_invoices', 'manage_returns',
            'view_financial_reports', 'manage_landed_costs', 'manage_price_suggestions', 'manage_profitability',
            'manage_currencies', 'manage_exchange_rates',
            'use_ai_extraction', 'use_voice_assistant', 'manage_ai_prompts', 'view_ai_usage', 'manage_ocr',
            'view_dashboard', 'view_reports', 'export_reports',
        ];
        $managerPermIds = \App\Models\Permission::where('guard_name', 'web')->whereIn('name', $managerPermissions)->pluck('id')->toArray();
        $manager->permissions()->sync($managerPermIds);
    }
    if ($staff) {
        $staffPermissions = [
            'view_workspace', 'view_users',
            'view_trips', 'view_suppliers', 'view_products',
            'create_purchases', 'view_purchases', 'edit_purchases', 'receive_purchases',
            'create_expenses', 'view_expenses', 'edit_expenses',
            'view_inventory', 'view_low_stock_alerts',
            'create_sales', 'view_sales', 'edit_sales', 'manage_customers',
            'use_ai_extraction', 'use_voice_assistant', 'view_ai_usage', 'manage_ocr',
            'view_dashboard', 'view_reports',
        ];
        $staffPermIds = \App\Models\Permission::where('guard_name', 'web')->whereIn('name', $staffPermissions)->pluck('id')->toArray();
        $staff->permissions()->sync($staffPermIds);
    }
    if ($accountant) {
        $accountantPermissions = [
            'view_workspace', 'view_users',
            'view_trips', 'view_purchases',
            'view_expenses', 'approve_expenses', 'allocate_expenses',
            'view_inventory',
            'view_sales', 'manage_sale_payments', 'manage_invoices',
            'view_financial_reports', 'manage_landed_costs', 'manage_profitability',
            'manage_currencies', 'manage_exchange_rates', 'manage_purchase_payments',
            'view_dashboard', 'view_reports', 'export_reports',
        ];
        $accountantPermIds = \App\Models\Permission::where('guard_name', 'web')->whereIn('name', $accountantPermissions)->pluck('id')->toArray();
        $accountant->permissions()->sync($accountantPermIds);
    }
});

$config->in('Feature');