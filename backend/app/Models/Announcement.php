<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** Message de la plateforme, montre a tous les commercants entre deux dates. */
class Announcement extends Model
{
    use HasUuid;

    protected $guarded = [];

    protected $casts = ['title' => 'array', 'body' => 'array', 'starts_at' => 'datetime', 'ends_at' => 'datetime'];

    public function scopeCurrent(Builder $query): Builder
    {
        return $query->where('starts_at', '<=', now())->where(fn (Builder $end) => $end->whereNull('ends_at')->orWhere('ends_at', '>', now()));
    }

    /** Texte dans la langue demandee, sinon en francais. */
    public function text(string $field, string $locale): string
    {
        return ($this->{$field}[$locale] ?? null) ?: $this->{$field}['fr'];
    }
}
