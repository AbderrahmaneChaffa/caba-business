<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\PurchaseReception;
use App\Models\User;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Arrivee des achats en stock, en une ou plusieurs fois. Chaque ligne recue devient un lot, au cout de
 * revient de la ligne.
 */
class ReceptionService
{
    public function __construct(
        private readonly CostUpdater $costs,
        private readonly CodeGenerator $codes,
        private readonly StockService $stock,
        private readonly StockLedger $ledger,
    ) {
    }

    /**
     * Sans « items », tout ce qui reste a recevoir. « rest » dit ce que devient le reste : attendu plus tard,
     * ou manquant pour de bon. Le cout des pieces manquantes reste a leur charge : il ne rencherit pas les autres.
     *
     * @param  array{received_date: string, warehouse_id?: ?string, notes?: ?string, rest?: string, items?: list<array<string, mixed>>}  $data
     */
    public function receive(string $id, array $data, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $data, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);

            if (!in_array('received', Purchase::TRANSITIONS[$purchase->status], true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', "A purchase that is {$purchase->status} cannot be received.");
            }
            $items = $purchase->items()->with('product.baseUnit')->get()->keyBy('id');

            return $this->record($purchase, $items, $this->lines($items, $data), $data, $user->id);
        }, 3);
    }

    /** Achat deja recu avant que le stock existe : il entre en stock a sa date de reception. */
    public function receivePast(Purchase $purchase): void
    {
        DB::transaction(function () use ($purchase) {
            $items = $purchase->items()->with('product.baseUnit')->get()->keyBy('id');
            $date = $purchase->received_date->toDateString();
            $this->record($purchase, $items, $this->lines($items, []), ['received_date' => $date], $purchase->created_by);
        });
    }

    public function cancel(string $id, string $reception, string $reason, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $reception, $reason, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);
            $reception = $purchase->receptions()->findOrFail($reception);

            if ($reception->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This reception is already cancelled.');
            }

            return $this->undo($purchase, [$reception], $reason, $user);
        }, 3);
    }

    /** Annule toutes les receptions : l'achat redevient « commande ». */
    public function cancelAll(string $id, ?string $reason, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $reason, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);

            return $this->undo($purchase, $purchase->receptions()->valid()->get(), $reason, $user);
        }, 3);
    }

    /**
     * @param  Collection<string, PurchaseItem>  $items
     * @param  array<string, array{quantity: BigDecimal, missing: BigDecimal}>  $lines
     * @param  array<string, mixed>  $data
     */
    private function record(Purchase $purchase, Collection $items, array $lines, array $data, string $userId): Purchase
    {
        $this->costs->lockTrips($purchase->trip_id);

        foreach ($lines as $itemId => $line) {
            $items[$itemId]->quantity_received = (string) $line['quantity']->plus($items[$itemId]->quantity_received);
            $items[$itemId]->quantity_missing = (string) $line['missing']->plus($items[$itemId]->quantity_missing);
            // Hors journal : la reception elle-meme y figure
            PurchaseItem::whereKey($itemId)->toBase()->update($items[$itemId]->only(['quantity_received', 'quantity_missing']));
        }
        $complete = $items->every(fn (PurchaseItem $item) => $item->remainingToReceive()->isZero());
        $purchase->update(['status' => $complete ? 'received' : 'partial', 'received_date' => $complete ? $data['received_date'] : null]);
        // Un brouillon recu directement n'a pas encore de cout de revient
        $this->costs->refresh([$purchase->trip_id], [$purchase->id]);

        $reception = $purchase->receptions()->create([
            'warehouse_id' => $this->stock->warehouse($data['warehouse_id'] ?? null)->id,
            'code' => $this->codes->next(PurchaseReception::class, 'REC'),
            'received_date' => $data['received_date'],
            'notes' => $data['notes'] ?? null,
            'created_by' => $userId,
        ]);
        $this->ledger->lock($items->pluck('product_id'));

        foreach ($lines as $itemId => $line) {
            $item = $items[$itemId];
            $reception->items()->create(['purchase_item_id' => $itemId, 'quantity' => (string) $line['quantity'], 'quantity_missing' => (string) $line['missing']]);

            if ($item->product->track_inventory && $line['quantity']->isPositive()) {
                $this->ledger->enter([
                    'warehouse_id' => $reception->warehouse_id, 'product_id' => $item->product_id, 'variant_id' => $item->variant_id,
                    'purchase_item_id' => $itemId, 'reception_id' => $reception->id, 'received_date' => $data['received_date'],
                    'quantity_received' => (string) $line['quantity'],
                    'landed_unit_cost' => PurchaseItem::whereKey($itemId)->value('landed_cost_per_unit_dzd'),
                ], 'in', ['source_type' => 'purchase', 'source_id' => $purchase->id, 'moved_on' => $data['received_date']]);
            }
        }

        return $purchase;
    }

    /** @param  iterable<PurchaseReception>  $receptions */
    private function undo(Purchase $purchase, iterable $receptions, ?string $reason, User $user): Purchase
    {
        $this->costs->lockTrips($purchase->trip_id);
        $receptions = collect($receptions)->each->load(['items', 'batches.product']);
        $this->ledger->lock($receptions->pluck('batches')->flatten()->pluck('product_id'));

        foreach ($receptions as $reception) {
            foreach ($reception->batches as $batch) {
                $this->ledger->reverse($batch, ['source_type' => 'purchase', 'source_id' => $purchase->id, 'moved_on' => now(app('current_workspace')->timezone)->toDateString(), 'reason' => $reason]);
            }
            foreach ($reception->items as $line) {
                PurchaseItem::whereKey($line->purchase_item_id)->toBase()->update([
                    'quantity_received' => DB::raw("quantity_received - {$line->quantity}"),
                    'quantity_missing' => DB::raw("quantity_missing - {$line->quantity_missing}"),
                ]);
            }
            $reception->update(['cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);
        }
        $purchase->update(['status' => $purchase->receptions()->valid()->exists() ? 'partial' : 'ordered', 'received_date' => null]);

        return $purchase;
    }

    /**
     * @param  Collection<string, PurchaseItem>  $items
     * @param  array<string, mixed>  $data
     * @return array<string, array{quantity: BigDecimal, missing: BigDecimal}>
     */
    private function lines(Collection $items, array $data): array
    {
        $given = isset($data['items']) ? [] : $items->map(fn (PurchaseItem $item) => $item->remainingToReceive())->all();

        foreach ($data['items'] ?? [] as $index => $line) {
            $item = $items->get($line['purchase_item_id'])
                ?? throw ValidationException::withMessages(["items.{$index}.purchase_item_id" => __('validation.exists', ['attribute' => __('validation.attributes.product_id')])]);
            $given[$item->id] = $this->quantity($item, $line, $index);
        }
        $isMissing = ($data['rest'] ?? 'later') === 'missing';
        $lines = [];

        foreach ($items as $id => $item) {
            $quantity = $given[$id] ?? BigDecimal::zero();
            $missing = $isMissing ? $item->remainingToReceive()->minus($quantity) : BigDecimal::zero();

            if (!$quantity->plus($missing)->isZero()) {
                $lines[$id] = ['quantity' => $quantity, 'missing' => $missing];
            }
        }

        return $lines ?: throw ValidationException::withMessages(['items' => __('validation.nothing_received')]);
    }

    /** @param  array{quantity: string, unit_id?: ?string}  $line */
    private function quantity(PurchaseItem $item, array $line, int $index): BigDecimal
    {
        $refuse = fn (string $message, array $values = []) => throw ValidationException::withMessages(["items.{$index}.quantity" => __("validation.{$message}", $values)]);
        $quantity = BigDecimal::of($line['quantity']);

        // Le contenu du carton est celui de l'achat, meme si le produit a change de conditionnement depuis
        if (($line['unit_id'] ?? $item->product->base_unit_id) === $item->unit_id) {
            $exact = $quantity->toBigRational()->multipliedBy($item->quantity_base)->dividedBy($item->quantity);
            $quantity = $exact->toScale(6, RoundingMode::HalfEven);
        } elseif (isset($line['unit_id']) && $line['unit_id'] !== $item->product->base_unit_id) {
            throw ValidationException::withMessages(["items.{$index}.unit_id" => __('validation.exists', ['attribute' => __('validation.attributes.unit_id')])]);
        }
        if ($item->product->baseUnit->type === 'count' && $quantity->strippedOfTrailingZeros()->getScale() > 0) {
            $refuse('fractional_quantity');
        }
        if ($quantity->isGreaterThan($item->remainingToReceive())) {
            $refuse('reception_too_large', ['remaining' => $item->remainingToReceive()->strippedOfTrailingZeros()]);
        }

        return $quantity->toScale(6);
    }
}
