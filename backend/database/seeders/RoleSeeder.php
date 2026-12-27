<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class RoleSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $roles = [
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'owner',
                'guard_name' => 'web',
                'description' => 'Full access to everything including billing and workspace deletion',
                'is_default' => true,
                'is_system' => true,
                'level' => 100,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'admin',
                'guard_name' => 'web',
                'description' => 'Manage users, settings, and all business operations',
                'is_default' => true,
                'is_system' => true,
                'level' => 80,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'manager',
                'guard_name' => 'web',
                'description' => 'Manage trips, purchases, inventory, and sales',
                'is_default' => true,
                'is_system' => true,
                'level' => 60,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'staff',
                'guard_name' => 'web',
                'description' => 'Create and view trips, purchases, expenses, and sales',
                'is_default' => true,
                'is_system' => true,
                'level' => 40,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'accountant',
                'guard_name' => 'web',
                'description' => 'View financial reports, expenses, and manage payments',
                'is_default' => true,
                'is_system' => true,
                'level' => 50,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($roles as $role) {
            $this->upsertReference(
                'roles',
                ['name' => $role['name'], 'guard_name' => $role['guard_name'], 'workspace_id' => null],
                $role
            );
        }
    }
}