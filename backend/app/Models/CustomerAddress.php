<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/** Adresse de livraison enregistree par un acheteur. Hors de tout espace : seul son compte la lit. */
class CustomerAddress extends Model
{
    use HasUuid;

    public const MAX = 10;

    protected $guarded = ['id', 'user_id'];

    protected $casts = ['wilaya' => 'integer', 'is_default' => 'boolean'];
}
