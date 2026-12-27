<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class PaymentMethodSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $methods = [
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Bank Transfer',
                'type' => 'bank_transfer',
                'provider' => null,
                'config' => json_encode([
                    'requires_reference' => true,
                    'requires_proof' => true,
                    'instructions' => 'Transfer to company bank account. Include invoice reference in transfer description.',
                ]),
                'is_active' => true,
                'is_default' => true,
                'sort_order' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'CIB (Carte Interbancaire)',
                'type' => 'card',
                'provider' => 'cib',
                'config' => json_encode([
                    'requires_reference' => true,
                    'requires_proof' => false,
                    'instructions' => 'Pay via CIB card. Automatic confirmation.',
                ]),
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 2,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Edahabia',
                'type' => 'card',
                'provider' => 'edahabia',
                'config' => json_encode([
                    'requires_reference' => true,
                    'requires_proof' => false,
                    'instructions' => 'Pay via Edahabia card. Automatic confirmation.',
                ]),
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 3,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Cash',
                'type' => 'cash',
                'provider' => null,
                'config' => json_encode([
                    'requires_reference' => false,
                    'requires_proof' => true,
                    'instructions' => 'Cash payment. Requires receipt upload.',
                ]),
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 4,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($methods as $method) {
            $this->upsertReference(
                'payment_methods',
                ['name' => $method['name'], 'workspace_id' => null],
                $method
            );
        }
    }
}