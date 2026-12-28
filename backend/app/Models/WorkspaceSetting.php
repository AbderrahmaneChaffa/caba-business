<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkspaceSetting extends Model
{
    use HasFactory, \App\Models\Concerns\HasUuid;

    protected $fillable = [
        'workspace_id',
        'currency_settings',
        'number_formats',
        'date_formats',
        'invoice_settings',
        'pricing_settings',
        'email_templates',
        'notification_rules',
        'integration_settings',
        'ai_settings',
        'custom_fields',
        'alert_state',
    ];

    protected $casts = [
        'currency_settings' => 'array',
        'number_formats' => 'array',
        'date_formats' => 'array',
        'invoice_settings' => 'array',
        'pricing_settings' => 'array',
        'email_templates' => 'array',
        'notification_rules' => 'array',
        'integration_settings' => 'array',
        'ai_settings' => 'array',
        'custom_fields' => 'array',
        'alert_state' => 'array',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}