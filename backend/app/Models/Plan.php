<?php

namespace App\Models;

use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Plan extends Model
{
    use HasFactory, \App\Models\Concerns\HasUuid;

    protected $fillable = [
        'name',
        'slug',
        'description',
        'price_monthly',
        'price_yearly',
        'currency',
        'trial_days',
        'limits',
        'features',
        'is_active',
        'sort_order',
    ];

    protected $casts = [
        'price_monthly' => 'decimal:6',
        'price_yearly' => 'decimal:6',
        'limits' => 'array',
        'features' => 'array',
        'is_active' => 'boolean',
    ];

    public function subscriptions()
    {
        return $this->hasMany(Subscription::class);
    }

    public function getMonthlyPriceAttribute(): string
    {
        return number_format($this->price_monthly, 0, ',', ' ') . ' ' . $this->currency;
    }

    public function getYearlyPriceAttribute(): string
    {
        return number_format($this->price_yearly, 0, ',', ' ') . ' ' . $this->currency;
    }

    public function isFree(): bool
    {
        return BigDecimal::of($this->price_monthly)->isZero();
    }

    public function price(string $cycle): BigDecimal
    {
        return BigDecimal::of($cycle === 'yearly' ? $this->price_yearly : $this->price_monthly);
    }

    public function hasFeature(string $feature): bool
    {
        return $this->features[$feature] ?? false;
    }

    public function getLimit(string $limit): ?int
    {
        return $this->limits[$limit] ?? null;
    }
}
