<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class CurrencySeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $currencies = [
            [
                'id' => Str::uuid(),
                'code' => 'DZD',
                'name' => 'Algerian Dinar',
                'symbol' => 'DA',
                'symbol_native' => 'د.ج',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => true,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'USD',
                'name' => 'US Dollar',
                'symbol' => '$',
                'symbol_native' => '$',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => true,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 2,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'EUR',
                'name' => 'Euro',
                'symbol' => '€',
                'symbol_native' => '€',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 3,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'CNY',
                'name' => 'Chinese Yuan',
                'symbol' => '¥',
                'symbol_native' => '¥',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 4,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'TRY',
                'name' => 'Turkish Lira',
                'symbol' => '₺',
                'symbol_native' => '₺',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 5,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'GBP',
                'name' => 'British Pound',
                'symbol' => '£',
                'symbol_native' => '£',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => true,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 6,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'SAR',
                'name' => 'Saudi Riyal',
                'symbol' => 'ر.س',
                'symbol_native' => 'ر.س',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 7,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'code' => 'AED',
                'name' => 'UAE Dirham',
                'symbol' => 'AED',
                'symbol_native' => 'د.إ',
                'decimal_places' => 2,
                'thousands_separator' => ',',
                'decimal_separator' => '.',
                'symbol_first' => false,
                'is_base' => false,
                'is_active' => true,
                'is_custom' => false,
                'sort_order' => 8,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($currencies as $currency) {
            $this->upsertReference('currencies', ['workspace_id' => null, 'code' => $currency['code']], $currency);
        }
    }
}
