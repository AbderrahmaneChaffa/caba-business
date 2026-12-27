<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * Le role « staff » cree et modifie fournisseurs et produits. La suppression definitive reste reservee
 * au proprietaire et a l'administrateur, comme pour le role « manager ».
 *
 * Sur une base neuve les roles n'existent pas encore : RolePermissionSeeder accorde les memes droits.
 */
return new class extends Migration
{
    private const PERMISSIONS = ['create_suppliers', 'edit_suppliers', 'create_products', 'edit_products', 'manage_product_variants'];

    public function up(): void
    {
        DB::table('role_has_permissions')->insertOrIgnore($this->grants());
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        foreach ($this->grants() as $grant) {
            DB::table('role_has_permissions')->where($grant)->delete();
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /** @return list<array{role_id: string, permission_id: string}> */
    private function grants(): array
    {
        $staff = DB::table('roles')->where('name', 'staff')->whereNull('workspace_id')->value('id');

        return $staff === null ? [] : DB::table('permissions')->whereIn('name', self::PERMISSIONS)->pluck('id')
            ->map(fn (string $id) => ['role_id' => $staff, 'permission_id' => $id])->all();
    }
};
