<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/** Choix d'un membre pour un evenement et un canal. Sans ligne : dans l'application, oui ; par e-mail, non. */
class NotificationPreference extends Model
{
    use BelongsToWorkspace, HasUuid;

    public const CHANNELS = ['app' => true, 'email' => false];

    protected $guarded = [];

    protected $casts = ['enabled' => 'boolean'];
}
