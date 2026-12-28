<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/** Un envoi de panier. Sa cle garantit qu'il n'est enregistre qu'une fois. Voir Checkout. */
class MarketCheckout extends Model
{
    use HasUuid;

    public const UPDATED_AT = null;

    protected $guarded = [];
}
