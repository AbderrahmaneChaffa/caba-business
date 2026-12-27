<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class AIPromptSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $prompts = [
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Purchase Invoice Extraction',
                'slug' => 'extract-purchase',
                'type' => 'extraction',
                'prompt_template' => 'Extract structured data from this purchase invoice. Return JSON with: supplier_name, invoice_number, invoice_date, currency, items (array of: product_name, quantity, unit, unit_price, total_price), subtotal, tax_amount, shipping_cost, customs_duty, total_amount, payment_terms. If any field is not found, use null. Invoice text: {{document_text}}',
                'variables' => json_encode(['document_text']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'supplier_name' => ['type' => ['string', 'null']],
                        'invoice_number' => ['type' => ['string', 'null']],
                        'invoice_date' => ['type' => ['string', 'null'], 'format' => 'date'],
                        'currency' => ['type' => ['string', 'null']],
                        'items' => [
                            'type' => 'array',
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'product_name' => ['type' => 'string'],
                                    'quantity' => ['type' => 'number'],
                                    'unit' => ['type' => ['string', 'null']],
                                    'unit_price' => ['type' => 'number'],
                                    'total_price' => ['type' => 'number'],
                                ],
                                'required' => ['product_name', 'quantity', 'unit_price'],
                            ],
                        ],
                        'subtotal' => ['type' => ['number', 'null']],
                        'tax_amount' => ['type' => ['number', 'null']],
                        'shipping_cost' => ['type' => ['number', 'null']],
                        'customs_duty' => ['type' => ['number', 'null']],
                        'total_amount' => ['type' => ['number', 'null']],
                        'payment_terms' => ['type' => ['string', 'null']],
                    ],
                    'required' => ['items'],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 4000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Expense Receipt Extraction',
                'slug' => 'extract-expense',
                'type' => 'extraction',
                'prompt_template' => 'Extract structured data from this expense receipt. Return JSON with: vendor_name, receipt_number, receipt_date, currency, category (transport, customs, insurance, storage, travel, bank_fees, packaging, quality_control, marketing, professional, office, other), amount, tax_amount, payment_method, description. If any field is not found, use null. Receipt text: {{document_text}}',
                'variables' => json_encode(['document_text']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'vendor_name' => ['type' => ['string', 'null']],
                        'receipt_number' => ['type' => ['string', 'null']],
                        'receipt_date' => ['type' => ['string', 'null'], 'format' => 'date'],
                        'currency' => ['type' => ['string', 'null']],
                        'category' => ['type' => ['string', 'null']],
                        'amount' => ['type' => ['number', 'null']],
                        'tax_amount' => ['type' => ['number', 'null']],
                        'payment_method' => ['type' => ['string', 'null']],
                        'description' => ['type' => ['string', 'null']],
                    ],
                    'required' => ['amount'],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 2000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Sale Invoice Extraction',
                'slug' => 'extract-sale',
                'type' => 'extraction',
                'prompt_template' => 'Extract structured data from this sale invoice. Return JSON with: customer_name, invoice_number, invoice_date, currency, items (array of: product_name, quantity, unit, unit_price, discount_percentage, tax_percentage, total_price), subtotal, discount_amount, tax_amount, shipping_cost, total_amount, payment_terms. If any field is not found, use null. Invoice text: {{document_text}}',
                'variables' => json_encode(['document_text']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'customer_name' => ['type' => ['string', 'null']],
                        'invoice_number' => ['type' => ['string', 'null']],
                        'invoice_date' => ['type' => ['string', 'null'], 'format' => 'date'],
                        'currency' => ['type' => ['string', 'null']],
                        'items' => [
                            'type' => 'array',
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'product_name' => ['type' => 'string'],
                                    'quantity' => ['type' => 'number'],
                                    'unit' => ['type' => ['string', 'null']],
                                    'unit_price' => ['type' => 'number'],
                                    'discount_percentage' => ['type' => ['number', 'null']],
                                    'tax_percentage' => ['type' => ['number', 'null']],
                                    'total_price' => ['type' => 'number'],
                                ],
                                'required' => ['product_name', 'quantity', 'unit_price'],
                            ],
                        ],
                        'subtotal' => ['type' => ['number', 'null']],
                        'discount_amount' => ['type' => ['number', 'null']],
                        'tax_amount' => ['type' => ['number', 'null']],
                        'shipping_cost' => ['type' => ['number', 'null']],
                        'total_amount' => ['type' => ['number', 'null']],
                        'payment_terms' => ['type' => ['string', 'null']],
                    ],
                    'required' => ['items'],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 4000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Voice Intent Classification',
                'slug' => 'voice-intent',
                'type' => 'voice_intent',
                'prompt_template' => 'Classify the user\'s voice command into one of these intents: create_purchase, create_expense, create_sale, create_trip, query_inventory, query_financial, query_trip, unknown. Return JSON with: intent, confidence (0-1), entities (extracted parameters). User said: "{{transcript}}"',
                'variables' => json_encode(['transcript']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'intent' => ['type' => 'string', 'enum' => ['create_purchase', 'create_expense', 'create_sale', 'create_trip', 'query_inventory', 'query_financial', 'query_trip', 'unknown']],
                        'confidence' => ['type' => 'number', 'minimum' => 0, 'maximum' => 1],
                        'entities' => ['type' => 'object'],
                    ],
                    'required' => ['intent', 'confidence'],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 1000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'Natural Language Query',
                'slug' => 'nl-query',
                'type' => 'query',
                'prompt_template' => 'Convert the user\'s natural language question into a structured query for the database. Return JSON with: entity_type (trips, purchases, expenses, inventory, sales, customers, suppliers), filters (object), group_by (optional), metrics (array), time_range (optional). Question: "{{question}}"',
                'variables' => json_encode(['question']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'entity_type' => ['type' => 'string', 'enum' => ['trips', 'purchases', 'expenses', 'inventory', 'sales', 'customers', 'suppliers']],
                        'filters' => ['type' => 'object'],
                        'group_by' => ['type' => ['string', 'null']],
                        'metrics' => ['type' => 'array', 'items' => ['type' => 'string']],
                        'time_range' => ['type' => 'object'],
                    ],
                    'required' => ['entity_type'],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 2000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'workspace_id' => null,
                'name' => 'OCR Invoice Extraction',
                'slug' => 'ocr-invoice',
                'type' => 'ocr',
                'prompt_template' => 'Extract structured data from this invoice image/text. Return JSON with all invoice fields including line items. Text: "{{ocr_text}}"',
                'variables' => json_encode(['ocr_text']),
                'response_schema' => json_encode([
                    'type' => 'object',
                    'properties' => [
                        'invoice_number' => ['type' => ['string', 'null']],
                        'invoice_date' => ['type' => ['string', 'null'], 'format' => 'date'],
                        'supplier_name' => ['type' => ['string', 'null']],
                        'customer_name' => ['type' => ['string', 'null']],
                        'currency' => ['type' => ['string', 'null']],
                        'items' => ['type' => 'array'],
                        'subtotal' => ['type' => ['number', 'null']],
                        'tax_amount' => ['type' => ['number', 'null']],
                        'total_amount' => ['type' => ['number', 'null']],
                    ],
                ]),
                'model' => 'nvidia/nemotron-3-ultra-550b-a55b',
                'temperature' => 0.1,
                'max_tokens' => 4000,
                'is_active' => true,
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($prompts as $prompt) {
            $this->upsertReference(
                'ai_prompts',
                ['slug' => $prompt['slug'], 'workspace_id' => null],
                $prompt
            );
        }
    }
}