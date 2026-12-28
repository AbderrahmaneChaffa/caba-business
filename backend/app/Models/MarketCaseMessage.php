<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/** Reponse dans une reclamation. Jamais modifiee ensuite. */
class MarketCaseMessage extends Model
{
    use BelongsToWorkspace, HasUuid;

    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    protected $dateFormat = 'Y-m-d H:i:s.v';
}
