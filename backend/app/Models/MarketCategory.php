<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Categorie publique de Caba Market, tenue par l'administration. Sans rapport avec les categories d'un espace. */
class MarketCategory extends Model
{
    use Concerns\HasUuid;

    /** Dessins proposes ; l'interface connait chacun d'eux. */
    public const ICONS = ['shirt', 'footprints', 'watch', 'gem', 'sparkles', 'smartphone', 'tv', 'sofa', 'utensils', 'baby', 'toy', 'dumbbell', 'car', 'wrench', 'book', 'briefcase', 'leaf', 'package'];

    protected $guarded = [];

    protected $casts = ['name' => 'array', 'is_active' => 'boolean', 'position' => 'integer'];

    public function listings(): HasMany
    {
        return $this->hasMany(Listing::class);
    }

    /** @return array{slug: string, name: array<string, string>, icon: string} */
    public function card(): array
    {
        return $this->only(['slug', 'name', 'icon']);
    }
}
