<?php

namespace Database\Seeders;

use Database\Seeders\Concerns\UpsertsReferenceData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class SystemSettingsSeeder extends Seeder
{
    use UpsertsReferenceData;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $settings = [
            // General
            ['key' => 'app_name', 'group' => 'general', 'value' => 'Caba Business', 'type' => 'string', 'description' => 'Application name', 'is_public' => true, 'is_editable' => true],
            ['key' => 'default_timezone', 'group' => 'general', 'value' => 'Africa/Algiers', 'type' => 'string', 'description' => 'Default timezone', 'is_public' => true, 'is_editable' => true],
            ['key' => 'default_locale', 'group' => 'general', 'value' => 'fr', 'type' => 'string', 'description' => 'Default locale', 'is_public' => true, 'is_editable' => true],
            ['key' => 'default_currency', 'group' => 'general', 'value' => 'DZD', 'type' => 'string', 'description' => 'Default currency', 'is_public' => true, 'is_editable' => true],
            ['key' => 'maintenance_mode', 'group' => 'general', 'value' => 'false', 'type' => 'boolean', 'description' => 'Maintenance mode', 'is_public' => false, 'is_editable' => true],

            // AI Settings
            ['key' => 'ai_provider', 'group' => 'ai', 'value' => 'nvidia', 'type' => 'string', 'description' => 'AI provider', 'is_public' => false, 'is_editable' => true],
            ['key' => 'ai_base_url', 'group' => 'ai', 'value' => 'https://integrate.api.nvidia.com/v1', 'type' => 'string', 'description' => 'AI API base URL', 'is_public' => false, 'is_editable' => true],
            ['key' => 'ai_model', 'group' => 'ai', 'value' => 'nvidia/nemotron-3-ultra-550b-a55b', 'type' => 'string', 'description' => 'AI model', 'is_public' => false, 'is_editable' => true],
            ['key' => 'ai_default_monthly_tokens', 'group' => 'ai', 'value' => '100000', 'type' => 'integer', 'description' => 'Default monthly token limit per workspace', 'is_public' => false, 'is_editable' => true],
            ['key' => 'ai_timeout', 'group' => 'ai', 'value' => '30', 'type' => 'integer', 'description' => 'AI request timeout in seconds', 'is_public' => false, 'is_editable' => true],
            ['key' => 'ai_max_retries', 'group' => 'ai', 'value' => '3', 'type' => 'integer', 'description' => 'AI max retries', 'is_public' => false, 'is_editable' => true],

            // Email Settings
            ['key' => 'mail_from_address', 'group' => 'email', 'value' => 'noreply@caba.business', 'type' => 'string', 'description' => 'From email address', 'is_public' => false, 'is_editable' => true],
            ['key' => 'mail_from_name', 'group' => 'email', 'value' => 'Caba Business', 'type' => 'string', 'description' => 'From name', 'is_public' => false, 'is_editable' => true],

            // Security Settings
            ['key' => 'password_min_length', 'group' => 'security', 'value' => '8', 'type' => 'integer', 'description' => 'Minimum password length', 'is_public' => false, 'is_editable' => true],
            ['key' => 'two_factor_enabled', 'group' => 'security', 'value' => 'true', 'type' => 'boolean', 'description' => 'Enable two-factor authentication', 'is_public' => false, 'is_editable' => true],
            ['key' => 'session_lifetime', 'group' => 'security', 'value' => '120', 'type' => 'integer', 'description' => 'Session lifetime in minutes', 'is_public' => false, 'is_editable' => true],
            ['key' => 'api_rate_limit', 'group' => 'security', 'value' => '60', 'type' => 'integer', 'description' => 'API requests per minute', 'is_public' => false, 'is_editable' => true],

            // File Upload Settings
            ['key' => 'max_file_size_mb', 'group' => 'storage', 'value' => '10', 'type' => 'integer', 'description' => 'Maximum file upload size in MB', 'is_public' => false, 'is_editable' => true],
            ['key' => 'allowed_file_types', 'group' => 'storage', 'value' => '["pdf", "jpg", "jpeg", "png", "webp", "doc", "docx", "xls", "xlsx", "csv"]', 'type' => 'json', 'description' => 'Allowed file types', 'is_public' => false, 'is_editable' => true],

            // Financial Settings
            ['key' => 'algerian_rounding', 'group' => 'financial', 'value' => '50', 'type' => 'integer', 'description' => 'Algerian rounding to nearest (DZD)', 'is_public' => false, 'is_editable' => true],
            ['key' => 'default_margin_tiers', 'group' => 'financial', 'value' => '[{"name":"economy","margin":15},{"name":"standard","margin":25},{"name":"premium","margin":35},{"name":"luxury","margin":50},{"name":"wholesale","margin":10},{"name":"clearance","margin":5}]', 'type' => 'json', 'description' => 'Default margin tiers for price suggestions', 'is_public' => false, 'is_editable' => true],

            // PWA Settings
            ['key' => 'pwa_enabled', 'group' => 'pwa', 'value' => 'true', 'type' => 'boolean', 'description' => 'Enable PWA features', 'is_public' => true, 'is_editable' => true],
            ['key' => 'pwa_offline_enabled', 'group' => 'pwa', 'value' => 'true', 'type' => 'boolean', 'description' => 'Enable offline support', 'is_public' => true, 'is_editable' => true],
        ];

        foreach ($settings as $setting) {
            $this->upsertReference(
                'system_settings',
                ['key' => $setting['key']],
                array_merge($setting, [
                    'id' => Str::uuid(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ])
            );
        }
    }
}