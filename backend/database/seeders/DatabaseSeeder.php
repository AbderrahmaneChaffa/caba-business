<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Core reference data (no dependencies)
        $this->call(CurrencySeeder::class);
        $this->call(UnitSeeder::class);

        // Expense categories
        $this->call(ExpenseCategorySeeder::class);

        // Roles and permissions
        $this->call(RoleSeeder::class);
        $this->call(PermissionSeeder::class);
        $this->call(RolePermissionSeeder::class);

        // Plans and payment methods
        $this->call(PlanSeeder::class);
        $this->call(PaymentMethodSeeder::class);

        // AI prompts
        $this->call(AIPromptSeeder::class);

        // System settings
        $this->call(SystemSettingsSeeder::class);

        // Caba Market
        $this->call(MarketCategorySeeder::class);
    }
}