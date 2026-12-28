<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

class RolePermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Get role IDs
        $owner = DB::table('roles')->where('name', 'owner')->whereNull('workspace_id')->first();
        $admin = DB::table('roles')->where('name', 'admin')->whereNull('workspace_id')->first();
        $manager = DB::table('roles')->where('name', 'manager')->whereNull('workspace_id')->first();
        $staff = DB::table('roles')->where('name', 'staff')->whereNull('workspace_id')->first();
        $accountant = DB::table('roles')->where('name', 'accountant')->whereNull('workspace_id')->first();

        if (!$owner || !$admin || !$manager || !$staff || !$accountant) {
            $this->command->warn('Some roles not found, skipping role-permission assignment');
            return;
        }

        // Get all permission IDs
        $permissions = DB::table('permissions')->where('guard_name', 'web')->pluck('id', 'name');

        // Owner gets all permissions
        $allPermissionIds = $permissions->values()->toArray();
        $this->assignPermissions($owner->id, $allPermissionIds);

        // Admin gets all except workspace deletion and billing management
        $adminPermissions = $permissions->except(['manage_subscription'])->values()->toArray();
        $this->assignPermissions($admin->id, $adminPermissions);

        // Manager gets operational permissions
        $managerPermissions = [
            'view_workspace',
            'view_users',
            'view_roles',
            'view_subscription',
            'view_payments',
            'create_trips', 'view_trips', 'edit_trips', 'manage_trip_budgets',
            'create_suppliers', 'view_suppliers', 'edit_suppliers',
            'create_products', 'view_products', 'edit_products', 'manage_product_variants', 'manage_units',
            'create_purchases', 'view_purchases', 'edit_purchases', 'receive_purchases', 'manage_purchase_payments',
            'create_expenses', 'view_expenses', 'edit_expenses', 'allocate_expenses', 'manage_expense_categories',
            'view_inventory', 'manage_warehouses', 'manage_stock_movements', 'manage_inventory_batches', 'view_low_stock_alerts',
            'create_sales', 'view_sales', 'edit_sales', 'manage_customers', 'manage_sale_payments', 'manage_invoices', 'manage_returns',
            'manage_listings', 'view_market_orders', 'manage_market_orders',
            'view_financial_reports', 'manage_landed_costs', 'manage_price_suggestions', 'manage_profitability',
            'manage_currencies', 'manage_exchange_rates',
            'use_ai_extraction', 'use_voice_assistant', 'manage_ai_prompts', 'view_ai_usage', 'manage_ocr',
            'view_dashboard', 'view_reports', 'export_reports',
        ];
        $this->assignPermissionsByName($manager->id, $managerPermissions, $permissions);

        // Staff gets basic operational permissions
        $staffPermissions = [
            'view_workspace',
            'view_users',
            'view_trips',
            'create_suppliers', 'view_suppliers', 'edit_suppliers',
            'create_products', 'view_products', 'edit_products', 'manage_product_variants',
            'create_purchases', 'view_purchases', 'edit_purchases', 'receive_purchases',
            'create_expenses', 'view_expenses', 'edit_expenses',
            'view_inventory', 'view_low_stock_alerts',
            'create_sales', 'view_sales', 'edit_sales', 'manage_customers',
            'view_market_orders', 'manage_market_orders',
            'use_ai_extraction', 'use_voice_assistant', 'view_ai_usage', 'manage_ocr',
            'view_dashboard', 'view_reports',
        ];
        $this->assignPermissionsByName($staff->id, $staffPermissions, $permissions);

        // Accountant gets financial permissions
        $accountantPermissions = [
            'view_workspace',
            'view_users',
            'view_trips',
            'view_purchases',
            'view_expenses', 'approve_expenses', 'allocate_expenses',
            'view_inventory',
            'view_sales', 'manage_sale_payments', 'manage_invoices', 'view_market_orders',
            'view_financial_reports', 'manage_landed_costs', 'manage_profitability',
            'manage_currencies', 'manage_exchange_rates', 'manage_purchase_payments',
            'view_dashboard', 'view_reports', 'export_reports',
        ];
        $this->assignPermissionsByName($accountant->id, $accountantPermissions, $permissions);

        // Le cache des permissions vit 24 h : sans cela l'API ignorerait celles qui viennent d'etre creees
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    private function assignPermissions($roleId, array $permissionIds): void
    {
        $data = array_map(fn ($pid) => [
            'permission_id' => $pid,
            'role_id' => $roleId,
        ], $permissionIds);

        DB::table('role_has_permissions')->upsert($data, ['permission_id', 'role_id']);
    }

    private function assignPermissionsByName($roleId, array $permissionNames, $permissions): void
    {
        $permissionIds = [];
        foreach ($permissionNames as $name) {
            if ($permissions->has($name)) {
                $permissionIds[] = $permissions[$name];
            }
        }
        $this->assignPermissions($roleId, $permissionIds);
    }
}