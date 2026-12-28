<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

/**
 * Reglages de la plateforme. Seuls ceux de EDITABLE ont un effet et se modifient : les autres lignes de
 * la table viennent des donnees initiales, leur valeur reelle est dans la configuration du serveur.
 */
class SystemSetting extends Model
{
    use HasUuid;

    /** cle => [type, valeur par defaut] */
    public const EDITABLE = [
        'registrations_open' => ['boolean', true],
        'support_email' => ['string', null],
        'support_phone' => ['string', null],
        'ai_enabled' => ['boolean', true],
        // Compte sur lequel les commercants versent leur abonnement
        'transfer_holder' => ['string', null],
        'transfer_bank' => ['string', null],
        'transfer_account' => ['string', null],
        'transfer_note' => ['string', null],
        // Caba Market : ferme au public tant que l'administration ne l'ouvre pas
        'market_open' => ['boolean', false],
        'market_review_stores' => ['boolean', true],
        'market_review_listings' => ['boolean', false],
        // Une commande sans reponse est annulee, et ses pieces redeviennent disponibles
        'market_order_hours' => ['integer', 72],
    ];

    protected $guarded = [];

    /** @return array<string, mixed> */
    public static function current(): array
    {
        $stored = self::whereIn('key', array_keys(self::EDITABLE))->pluck('value', 'key');

        return collect(self::EDITABLE)->map(fn (array $setting, string $key) => match (true) {
            !$stored->has($key) => $setting[1],
            $setting[0] === 'boolean' => $stored[$key] === 'true',
            $setting[0] === 'integer' => (int) $stored[$key],
            default => $stored[$key],
        })->all();
    }

    /** @param  array<string, mixed>  $values */
    public static function store(array $values): void
    {
        foreach ($values as $key => $value) {
            self::updateOrCreate(['key' => $key], [
                'group' => 'platform',
                'type' => self::EDITABLE[$key][0],
                'value' => is_bool($value) ? ($value ? 'true' : 'false') : $value,
            ]);
        }
    }
}
