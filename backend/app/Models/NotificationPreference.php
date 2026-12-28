<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/** Choix d'un membre pour un evenement et un canal. Sans choix : dans l'application, oui ; par e-mail, non, sauf urgence. */
class NotificationPreference extends Model
{
    use BelongsToWorkspace, HasUuid;

    public const CHANNELS = ['app' => true, 'email' => false];

    /** Une commande attend une reponse sous peu : la decouvrir trop tard perd la vente. */
    private const EMAILED_BY_DEFAULT = ['market_order_received'];

    protected $guarded = [];

    protected $casts = ['enabled' => 'boolean'];

    public static function defaultFor(string $event, string $channel): bool
    {
        return self::CHANNELS[$channel] || in_array($event, self::EMAILED_BY_DEFAULT, true);
    }
}
