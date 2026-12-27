<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UsageTracking extends Model
{
    use HasFactory, \App\Models\Concerns\HasUuid;

    protected $fillable = [
        'workspace_id',
        'subscription_id',
        'metric',
        'current_value',
        'limit_value',
        'period_start',
        'period_end',
    ];

    protected $casts = [
        'period_start' => 'date',
        'period_end' => 'date',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function isOverLimit(): bool
    {
        if ($this->limit_value === null) {
            return false;
        }
        return $this->current_value >= $this->limit_value;
    }

    public function getPercentageUsed(): float
    {
        if ($this->limit_value === null || $this->limit_value === 0) {
            return 0;
        }
        return min(100, round(($this->current_value / $this->limit_value) * 100, 2));
    }

    // Pas « increment » : Eloquent definit deja cette methode, non statique, et PHP refuse la classe
    public static function recordUsage(string $workspaceId, string $metric, int $amount = 1): void
    {
        $today = now()->startOfMonth();
        $periodEnd = now()->endOfMonth();

        self::updateOrCreate(
            [
                'workspace_id' => $workspaceId,
                'metric' => $metric,
                'period_start' => $today,
                'period_end' => $periodEnd,
            ],
            [
                'current_value' => \DB::raw("current_value + {$amount}"),
            ]
        );
    }

    public static function releaseUsage(string $workspaceId, string $metric, int $amount = 1): void
    {
        $today = now()->startOfMonth();
        $periodEnd = now()->endOfMonth();

        self::where([
            'workspace_id' => $workspaceId,
            'metric' => $metric,
            'period_start' => $today,
            'period_end' => $periodEnd,
        ])->decrement('current_value', $amount);
    }
}