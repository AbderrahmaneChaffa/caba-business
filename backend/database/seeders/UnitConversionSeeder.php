<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * N'est plus appele : ces contenus fixes (« 1 carton = 24 pieces ») sont faux pour la plupart des produits.
 * Le contenu d'un carton se definit sur chaque produit (table product_packagings).
 */
class UnitConversionSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Get unit IDs
        $piece = DB::table('units')->where('symbol', 'pcs')->whereNull('workspace_id')->first();
        $carton = DB::table('units')->where('symbol', 'ctn')->whereNull('workspace_id')->first();
        $box = DB::table('units')->where('symbol', 'box')->whereNull('workspace_id')->first();
        $pack = DB::table('units')->where('symbol', 'pack')->whereNull('workspace_id')->first();
        $dozen = DB::table('units')->where('symbol', 'dz')->whereNull('workspace_id')->first();
        $kg = DB::table('units')->where('symbol', 'kg')->whereNull('workspace_id')->first();
        $g = DB::table('units')->where('symbol', 'g')->whereNull('workspace_id')->first();
        $ton = DB::table('units')->where('symbol', 't')->whereNull('workspace_id')->first();
        $liter = DB::table('units')->where('symbol', 'L')->whereNull('workspace_id')->first();
        $ml = DB::table('units')->where('symbol', 'ml')->whereNull('workspace_id')->first();
        $m3 = DB::table('units')->where('symbol', 'm³')->whereNull('workspace_id')->first();
        $meter = DB::table('units')->where('symbol', 'm')->whereNull('workspace_id')->where('type', 'length')->first();
        $cm = DB::table('units')->where('symbol', 'cm')->whereNull('workspace_id')->first();
        $mm = DB::table('units')->where('symbol', 'mm')->whereNull('workspace_id')->first();
        $m2 = DB::table('units')->where('symbol', 'm²')->whereNull('workspace_id')->first();

        if (!$piece || !$carton || !$box || !$pack || !$dozen || !$kg || !$g || !$ton || !$liter || !$ml || !$m3 || !$meter || !$cm || !$mm || !$m2) {
            $this->command->warn('Some units not found, skipping unit conversions');
            return;
        }

        $conversions = [
            // Count conversions
            ['from_unit_id' => $carton->id, 'to_unit_id' => $piece->id, 'factor' => 24, 'is_default' => true],
            ['from_unit_id' => $box->id, 'to_unit_id' => $piece->id, 'factor' => 12, 'is_default' => true],
            ['from_unit_id' => $pack->id, 'to_unit_id' => $piece->id, 'factor' => 6, 'is_default' => true],
            ['from_unit_id' => $dozen->id, 'to_unit_id' => $piece->id, 'factor' => 12, 'is_default' => true],
            ['from_unit_id' => $piece->id, 'to_unit_id' => $carton->id, 'factor' => 1/24, 'is_default' => true],
            ['from_unit_id' => $piece->id, 'to_unit_id' => $box->id, 'factor' => 1/12, 'is_default' => true],
            ['from_unit_id' => $piece->id, 'to_unit_id' => $pack->id, 'factor' => 1/6, 'is_default' => true],
            ['from_unit_id' => $piece->id, 'to_unit_id' => $dozen->id, 'factor' => 1/12, 'is_default' => true],

            // Weight conversions
            ['from_unit_id' => $kg->id, 'to_unit_id' => $g->id, 'factor' => 1000, 'is_default' => true],
            ['from_unit_id' => $ton->id, 'to_unit_id' => $kg->id, 'factor' => 1000, 'is_default' => true],
            ['from_unit_id' => $g->id, 'to_unit_id' => $kg->id, 'factor' => 0.001, 'is_default' => true],
            ['from_unit_id' => $kg->id, 'to_unit_id' => $ton->id, 'factor' => 0.001, 'is_default' => true],

            // Volume conversions
            ['from_unit_id' => $liter->id, 'to_unit_id' => $ml->id, 'factor' => 1000, 'is_default' => true],
            ['from_unit_id' => $m3->id, 'to_unit_id' => $liter->id, 'factor' => 1000, 'is_default' => true],
            ['from_unit_id' => $ml->id, 'to_unit_id' => $liter->id, 'factor' => 0.001, 'is_default' => true],
            ['from_unit_id' => $liter->id, 'to_unit_id' => $m3->id, 'factor' => 0.001, 'is_default' => true],

            // Length conversions
            ['from_unit_id' => $meter->id, 'to_unit_id' => $cm->id, 'factor' => 100, 'is_default' => true],
            ['from_unit_id' => $meter->id, 'to_unit_id' => $mm->id, 'factor' => 1000, 'is_default' => true],
            ['from_unit_id' => $cm->id, 'to_unit_id' => $meter->id, 'factor' => 0.01, 'is_default' => true],
            ['from_unit_id' => $mm->id, 'to_unit_id' => $meter->id, 'factor' => 0.001, 'is_default' => true],
            ['from_unit_id' => $cm->id, 'to_unit_id' => $mm->id, 'factor' => 10, 'is_default' => true],
            ['from_unit_id' => $mm->id, 'to_unit_id' => $cm->id, 'factor' => 0.1, 'is_default' => true],

            // Area conversions
            ['from_unit_id' => $m2->id, 'to_unit_id' => $meter->id, 'factor' => 1, 'is_default' => true], // Not directly convertible, placeholder
        ];

        foreach ($conversions as $conversion) {
            $this->upsertReference(
                'unit_conversions',
                [
                    'workspace_id' => null,
                    'from_unit_id' => $conversion['from_unit_id'],
                    'to_unit_id' => $conversion['to_unit_id'],
                ],
                [
                    'id' => Str::uuid(),
                    'factor' => $conversion['factor'],
                    'is_default' => $conversion['is_default'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );
        }
    }
}