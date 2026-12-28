<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Str;

/**
 * Retrouve la commande d'un acheteur, qui n'appartient a aucun espace. Il doit prouver qu'elle est a lui : cle
 * secrete du lien de suivi, ou numero et telephone ensemble. Une preuve fausse et une commande inconnue donnent
 * la meme reponse.
 */
final class OrderAccess
{
    /** Ni O ni 0, ni I ni 1, ni L : un numero se dicte au telephone. */
    private const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    /** Tire au hasard : il ne dit ni combien de commandes existent, ni laquelle suit. */
    public static function newNumber(): string
    {
        do {
            $letters = '';
            for ($i = 0; $i < 8; $i++) {
                $letters .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)];
            }
            $number = self::format($letters);
        } while (CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->where('number', $number)->exists()));

        return $number;
    }

    /** Calculee, jamais enregistree : une copie de la base ne donne pas les liens de suivi. */
    public static function key(MarketOrder $order): string
    {
        return hash_hmac('sha256', "market-order:{$order->id}", config('app.key'));
    }

    /** Lien de suivi. La cle est dans le fragment : elle n'arrive dans aucun journal de serveur. */
    public static function url(MarketOrder $order): string
    {
        return rtrim(config('app.frontend_url'), '/') . "/market/orders/{$order->number}#" . self::key($order);
    }

    public function byKey(string $number, string $key): MarketOrder
    {
        return $this->find($number, fn (MarketOrder $order) => hash_equals(self::key($order), $key));
    }

    public function byPhone(string $number, string $phone): MarketOrder
    {
        return $this->find($number, fn (MarketOrder $order) => hash_equals($order->phone_key, Phone::key($phone)));
    }

    /**
     * Travaille dans l'espace de cette commande, une fois l'acheteur reconnu.
     *
     * @template T
     *
     * @param  Closure(MarketOrder): T  $work
     * @return T
     */
    public static function inside(MarketOrder $order, Closure $work): mixed
    {
        $workspace = CurrentWorkspace::everywhere(fn () => Workspace::withTrashed()->findOrFail($order->workspace_id));

        return CurrentWorkspace::within($workspace, fn () => $work($order));
    }

    /** @param  Closure(MarketOrder): bool  $isTheirs */
    private function find(string $number, Closure $isTheirs): MarketOrder
    {
        $letters = preg_replace('/^CM/', '', Str::upper(preg_replace('/[^A-Za-z0-9]/', '', $number)));
        $order = CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->where('number', self::format($letters))->first());

        return $order && $isTheirs($order) ? $order : throw (new ModelNotFoundException)->setModel(MarketOrder::class);
    }

    private static function format(string $letters): string
    {
        return 'CM-' . substr($letters, 0, 4) . '-' . substr($letters, 4);
    }
}
