<?php

namespace App\Demo;

use App\Models\User;
use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Random\Engine\Mt19937;
use Random\Randomizer;
use SplMinHeap;

/**
 * Ce que les seeders de demonstration partagent : l'espace, l'API appelee au nom de ses membres, les
 * identifiants deja crees, et un calendrier.
 *
 * Chaque module inscrit ses operations au calendrier. Elles sont ensuite jouees dans l'ordre, l'horloge reglee
 * sur leur date : une vente ne prend que la marchandise deja arrivee, et le journal porte la bonne heure.
 */
class DemoWorld
{
    /** @var array<string, string> nom => identifiant */
    public array $ids = [];

    public readonly DemoClient $api;

    /** Toujours les memes tirages : deux installations donnent la meme entreprise. */
    public readonly Randomizer $random;

    private readonly CarbonImmutable $now;

    /** @var SplMinHeap<array{int, int, Closure}> */
    private SplMinHeap $calendar;

    private int $order = 0;

    /** @param  array<string, User>  $members  un compte par role */
    public function __construct(public readonly Workspace $workspace, public readonly array $members, public readonly User $superAdmin, public readonly User $buyer)
    {
        $this->api = new DemoClient($workspace, $members);
        $this->random = new Randomizer(new Mt19937(2026));
        $this->now = CarbonImmutable::now('Africa/Algiers');
        $this->calendar = new SplMinHeap;

        foreach (['currencies' => 'code', 'units' => 'symbol', 'expense_categories' => 'slug', 'payment_methods' => 'name'] as $table => $key) {
            $this->ids += DB::table($table)->whereNull('workspace_id')->pluck('id', $key)->all();
        }
    }

    public function id(string $name): string
    {
        return $this->ids[$name];
    }

    /** Date d'il y a tant de jours. Un nombre negatif est dans l'avenir. */
    public function day(int $ago): string
    {
        return $this->now->subDays($ago)->toDateString();
    }

    /** Aujourd'hui, a l'heure que montre l'horloge de l'operation en cours. */
    public function today(): string
    {
        return Carbon::now('Africa/Algiers')->toDateString();
    }

    /** Inscrit une operation. Apres l'instant present, elle n'aura pas lieu. */
    public function on(int $ago, string $time, Closure $work): void
    {
        [$hour, $minute] = array_map(intval(...), explode(':', $time));
        $at = $this->now->subDays($ago)->setTime($hour, $minute, $this->order % 60);

        if ($at < $this->now) {
            $this->calendar->insert([$at->getTimestamp(), $this->order++, $work]);
        }
    }

    /** Joue le calendrier. Une operation peut en inscrire d'autres, plus tard. */
    public function play(): void
    {
        try {
            while (!$this->calendar->isEmpty()) {
                [$timestamp, , $work] = $this->calendar->extract();
                Carbon::setTestNow(Carbon::createFromTimestamp($timestamp, config('app.timezone')));
                $work();
            }
        } finally {
            Carbon::setTestNow();
            DemoClient::forgetContext();
        }
    }

    /** Un nombre entier entre deux bornes comprises. */
    public function between(int $low, int $high): int
    {
        return $this->random->getInt($low, $high);
    }

    public function chance(int $percent): bool
    {
        return $this->between(1, 100) <= $percent;
    }

    /**
     * @template T
     *
     * @param  non-empty-list<T>  $items
     * @return T
     */
    public function pick(array $items): mixed
    {
        return $items[$this->between(0, count($items) - 1)];
    }

    /**
     * Pieces qu'une vente peut prendre dans ce depot : les lots actifs, moins ce que des commandes en ligne reservent.
     *
     * @return array<string, int> « produit » ou « produit variante », selon le produit
     */
    public function stock(string $warehouseId): array
    {
        $sum = fn (Builder $lines, string $quantity) => $lines->groupBy('product_id', 'variant_id')->selectRaw("product_id, variant_id, sum({$quantity}) as pieces")->get()
            ->mapWithKeys(fn (object $row) => [self::article($row->product_id, $row->variant_id) => (int) $row->pieces])->all();

        $stock = $sum(DB::table('inventory_batches')->where('warehouse_id', $warehouseId)->where('status', 'active'), 'quantity_remaining');
        $reserved = $sum(DB::table('market_order_items')->join('market_orders', 'market_orders.id', '=', 'order_id')->where('warehouse_id', $warehouseId)->where('status', 'pending'), 'quantity_base');
        foreach ($reserved as $article => $pieces) {
            $stock[$article] = ($stock[$article] ?? 0) - $pieces;
        }

        return $stock;
    }

    public static function article(string $productId, ?string $variantId): string
    {
        return trim("{$productId} {$variantId}");
    }

    public function uuid(): string
    {
        return (string) Str::uuid();
    }
}
