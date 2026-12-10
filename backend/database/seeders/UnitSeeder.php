<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class UnitSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $units = [
            // Count units
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Piece',
                'symbol' => 'pcs',
                'symbol_native' => 'قطعة',
                'type' => 'count',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Carton',
                'symbol' => 'ctn',
                'symbol_native' => 'كرتون',
                'type' => 'count',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 2,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Box',
                'symbol' => 'box',
                'symbol_native' => 'صندوق',
                'type' => 'count',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 3,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Pack',
                'symbol' => 'pack',
                'symbol_native' => 'حزمة',
                'type' => 'count',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 4,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Dozen',
                'symbol' => 'dz',
                'symbol_native' => 'دزينة',
                'type' => 'count',
                'base_factor' => 12,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 5,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            // Weight units
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Kilogram',
                'symbol' => 'kg',
                'symbol_native' => 'كغ',
                'type' => 'weight',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 10,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Gram',
                'symbol' => 'g',
                'symbol_native' => 'غ',
                'type' => 'weight',
                'base_factor' => 0.001,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 11,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Ton',
                'symbol' => 't',
                'symbol_native' => 'طن',
                'type' => 'weight',
                'base_factor' => 1000,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 12,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            // Volume units
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Liter',
                'symbol' => 'L',
                'symbol_native' => 'لتر',
                'type' => 'volume',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 20,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Milliliter',
                'symbol' => 'ml',
                'symbol_native' => 'مل',
                'type' => 'volume',
                'base_factor' => 0.001,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 21,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Cubic Meter',
                'symbol' => 'm³',
                'symbol_native' => 'م³',
                'type' => 'volume',
                'base_factor' => 1000,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 22,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            // Length units
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Meter',
                'symbol' => 'm',
                'symbol_native' => 'م',
                'type' => 'length',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 30,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Centimeter',
                'symbol' => 'cm',
                'symbol_native' => 'سم',
                'type' => 'length',
                'base_factor' => 0.01,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 31,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Millimeter',
                'symbol' => 'mm',
                'symbol_native' => 'مم',
                'type' => 'length',
                'base_factor' => 0.001,
                'base_unit_id' => null,
                'is_base' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 32,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            // Area units
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Square Meter',
                'symbol' => 'm²',
                'symbol_native' => 'م²',
                'type' => 'area',
                'base_factor' => 1,
                'base_unit_id' => null,
                'is_base' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 40,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($units as $unit) {
            $exists = DB::table('units')
                ->where('workspace_id', $unit['workspace_id'])
                ->where('symbol', $unit['symbol'])
                ->exists();
            if ($exists) {
                $updateData = $unit;
                unset($updateData['id']);
                DB::table('units')
                    ->where('workspace_id', $unit['workspace_id'])
                    ->where('symbol', $unit['symbol'])
                    ->update($updateData);
            } else {
                DB::table('units')->insert($unit);
            }
        }
    }
}