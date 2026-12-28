<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class PlanSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $plans = [
            [
                'id' => Str::uuid(),
                'name' => 'Free',
                'slug' => 'free',
                'description' => 'Perfect for getting started with basic import management',
                'price_monthly' => 0,
                'price_yearly' => 0,
                'currency' => 'DZD',
                'trial_days' => 0,
                'limits' => json_encode([
                    'max_users' => 1,
                    'max_trips' => 3,
                    'max_products' => 50,
                    'max_ai_tokens_monthly' => 10000,
                    'max_storage_mb' => 100,
                    'max_api_calls_daily' => 100,
                ]),
                'features' => json_encode([
                    'trips' => true,
                    'purchases' => true,
                    'expenses' => true,
                    'inventory' => true,
                    'sales' => true,
                    'online_store' => true,
                    'basic_reports' => true,
                    'ai_extraction' => false,
                    'voice_assistant' => false,
                    'ocr' => false,
                    'multi_currency' => false,
                    'advanced_analytics' => false,
                    'api_access' => false,
                    'priority_support' => false,
                ]),
                'is_active' => true,
                'sort_order' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Starter',
                'slug' => 'starter',
                'description' => 'Ideal for small businesses managing regular imports',
                'price_monthly' => 990,
                'price_yearly' => 9900, // 10 months = 2 months free
                'currency' => 'DZD',
                'trial_days' => 14,
                'limits' => json_encode([
                    'max_users' => 3,
                    'max_trips' => 20,
                    'max_products' => 500,
                    'max_ai_tokens_monthly' => 50000,
                    'max_storage_mb' => 1000,
                    'max_api_calls_daily' => 1000,
                ]),
                'features' => json_encode([
                    'trips' => true,
                    'purchases' => true,
                    'expenses' => true,
                    'inventory' => true,
                    'sales' => true,
                    'online_store' => true,
                    'basic_reports' => true,
                    'ai_extraction' => true,
                    'voice_assistant' => false,
                    'ocr' => false,
                    'multi_currency' => true,
                    'advanced_analytics' => false,
                    'api_access' => false,
                    'priority_support' => false,
                ]),
                'is_active' => true,
                'sort_order' => 2,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pro',
                'slug' => 'pro',
                'description' => 'For growing businesses with advanced needs',
                'price_monthly' => 1990,
                'price_yearly' => 19900, // 10 months = 2 months free
                'currency' => 'DZD',
                'trial_days' => 14,
                'limits' => json_encode([
                    'max_users' => 10,
                    'max_trips' => 100,
                    'max_products' => 5000,
                    'max_ai_tokens_monthly' => 200000,
                    'max_storage_mb' => 10000,
                    'max_api_calls_daily' => 10000,
                ]),
                'features' => json_encode([
                    'trips' => true,
                    'purchases' => true,
                    'expenses' => true,
                    'inventory' => true,
                    'sales' => true,
                    'online_store' => true,
                    'basic_reports' => true,
                    'advanced_reports' => true,
                    'ai_extraction' => true,
                    'voice_assistant' => true,
                    'ocr' => true,
                    'multi_currency' => true,
                    'advanced_analytics' => true,
                    'api_access' => true,
                    'priority_support' => true,
                ]),
                'is_active' => true,
                'sort_order' => 3,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Business',
                'slug' => 'business',
                'description' => 'For established businesses with high volume operations',
                'price_monthly' => 3990,
                'price_yearly' => 39900, // 10 months = 2 months free
                'currency' => 'DZD',
                'trial_days' => 30,
                'limits' => json_encode([
                    'max_users' => 50,
                    'max_trips' => 1000,
                    'max_products' => 50000,
                    'max_ai_tokens_monthly' => 1000000,
                    'max_storage_mb' => 100000,
                    'max_api_calls_daily' => 100000,
                ]),
                'features' => json_encode([
                    'trips' => true,
                    'purchases' => true,
                    'expenses' => true,
                    'inventory' => true,
                    'sales' => true,
                    'online_store' => true,
                    'basic_reports' => true,
                    'advanced_reports' => true,
                    'custom_reports' => true,
                    'ai_extraction' => true,
                    'voice_assistant' => true,
                    'ocr' => true,
                    'multi_currency' => true,
                    'advanced_analytics' => true,
                    'predictive_analytics' => true,
                    'api_access' => true,
                    'webhooks' => true,
                    'sso' => true,
                    'priority_support' => true,
                    'dedicated_support' => true,
                ]),
                'is_active' => true,
                'sort_order' => 4,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        foreach ($plans as $plan) {
            $this->insertMissing('plans', ['slug' => $plan['slug']], $plan, ['limits', 'features']);
        }
    }
}