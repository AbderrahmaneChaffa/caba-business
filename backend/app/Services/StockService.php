<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\InventoryAdjustment;
use App\Models\InventoryTransfer;
use App\Models\Product;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Corrections de stock et transferts entre depots.
 */
class StockService
{
    public function __construct(
        private readonly StockLedger $ledger,
        private readonly CodeGenerator $codes,
        private readonly UnitConverter $units,
    ) {
    }

    /** Depot demande, ou celui par defaut. Le premier est cree a la premiere entree. A appeler dans une transaction. */
    public function warehouse(?string $id = null): Warehouse
    {
        if ($id) {
            $warehouse = Warehouse::findOrFail($id);
            if (!$warehouse->is_active) {
                throw ValidationException::withMessages(['warehouse_id' => __('validation.warehouse_inactive')]);
            }

            return $warehouse;
        }
        $default = fn () => Warehouse::where('is_default', true)->first();

        if ($warehouse = $default()) {
            return $warehouse;
        }
        // Le code verrouille l'espace : une demande simultanee attend ici, puis trouve le depot
        $code = $this->codes->next(Warehouse::class, 'DEP');

        return $default() ?? Warehouse::create([
            'code' => $code,
            'name' => match (Workspace::whereKey(CurrentWorkspace::id())->value('default_locale')) {
                'ar' => 'المخزن الرئيسي',
                'en' => 'Main warehouse',
                default => 'Dépôt principal',
            },
            'is_default' => true,
        ]);
    }

    /** @param  array<string, mixed>  $data */
    public function adjust(array $data, User $user): InventoryAdjustment
    {
        return DB::transaction(function () use ($data, $user) {
            $warehouse = $this->warehouse($data['warehouse_id'] ?? null);
            $code = $this->codes->next(InventoryAdjustment::class, 'ADJ');
            $product = $this->product($data, '');
            $variant = $data['variant_id'] ?? null;
            $this->ledger->lock([$product->id]);
            $onHand = $this->ledger->onHand($product->id, $variant, $warehouse->id);

            if ($data['type'] === 'correction') {
                $counted = $this->quantity($product, $data, 'counted_quantity');
                $quantity = $counted->minus($onHand);

                if ($quantity->isZero()) {
                    throw ValidationException::withMessages(['counted_quantity' => __('validation.stock_already_right')]);
                }
            } else {
                $quantity = $this->quantity($product, $data, 'quantity')->multipliedBy($data['type'] === 'decrease' ? -1 : 1);
            }

            $adjustment = new InventoryAdjustment([
                'id' => (string) Str::uuid(),
                'warehouse_id' => $warehouse->id, 'product_id' => $product->id, 'variant_id' => $variant,
                'code' => $code, 'type' => $data['type'], 'reason' => $data['reason'],
                'adjustment_date' => $data['adjustment_date'], 'notes' => $data['notes'] ?? null,
                'quantity' => (string) $quantity, 'counted_quantity' => isset($counted) ? (string) $counted : null,
                'created_by' => $user->id, 'approved_by' => $user->id, 'approved_at' => now(),
            ]);
            $source = ['source_type' => 'adjustment', 'source_id' => $adjustment->id, 'moved_on' => $data['adjustment_date'], 'reason' => $data['reason']];

            if ($quantity->isNegative()) {
                $parts = $this->ledger->withdraw($product, $variant, $warehouse->id, $quantity->negated(), 'adjustment', $source);
                $adjustment->fill(['total_cost' => (string) $parts->reduce(fn (BigDecimal $sum, array $part) => $sum->minus($part['cost']), BigDecimal::zero())])->save();

                return $adjustment;
            }
            $cost = $data['unit_cost'] ?? $this->ledger->lastCost($product->id, $variant)
                ?? throw ValidationException::withMessages(['unit_cost' => __('validation.unit_cost_unknown')]);
            $adjustment->fill(['total_cost' => (string) $quantity->multipliedBy($cost)->toScale(6, RoundingMode::HalfEven)])->save();
            $this->ledger->enter([
                'warehouse_id' => $warehouse->id, 'product_id' => $product->id, 'variant_id' => $variant,
                'adjustment_id' => $adjustment->id, 'received_date' => $data['adjustment_date'],
                'quantity_received' => (string) $quantity, 'landed_unit_cost' => (string) $cost,
            ], 'adjustment', $source);

            return $adjustment;
        }, 3);
    }

    /** @param  array<string, mixed>  $data */
    public function transfer(array $data, User $user): InventoryTransfer
    {
        return DB::transaction(function () use ($data, $user) {
            [$from, $to] = [$this->warehouse($data['from_warehouse_id']), $this->warehouse($data['to_warehouse_id'])];
            $transfer = InventoryTransfer::create([
                'from_warehouse_id' => $from->id, 'to_warehouse_id' => $to->id,
                'code' => $this->codes->next(InventoryTransfer::class, 'TRF'),
                'transfer_date' => $data['transfer_date'], 'expected_date' => $data['expected_date'] ?? null,
                'notes' => $data['notes'] ?? null, 'status' => 'in_transit', 'created_by' => $user->id,
            ]);
            $this->ledger->lock(array_column($data['items'], 'product_id'));

            foreach ($data['items'] as $index => $item) {
                $product = $this->product($item, "items.{$index}.");
                $quantity = $this->quantity($product, $item, 'quantity', "items.{$index}.");

                try {
                    $parts = $this->ledger->withdraw($product, $item['variant_id'] ?? null, $from->id, $quantity, 'transfer_out', $this->source($transfer, $data['transfer_date']));
                } catch (ApiException $error) {
                    // Montre sur la ligne concernee
                    throw ValidationException::withMessages(["items.{$index}.quantity" => __('validation.stock_insufficient', [
                        'available' => BigDecimal::of($error->details['available'])->strippedOfTrailingZeros(),
                    ])]);
                }
                foreach ($parts as $part) {
                    $this->ledger->ship($part['batch'], $part['quantity'], $part['carried'], $to->id, $transfer->id);
                }
            }
            if (!($data['in_transit'] ?? false)) {
                $this->arrive($transfer, $data['transfer_date'], $user);
            }

            return $transfer;
        }, 3);
    }

    public function receiveTransfer(string $id, string $date, User $user): InventoryTransfer
    {
        return DB::transaction(function () use ($id, $date, $user) {
            $transfer = InventoryTransfer::lockForUpdate()->findOrFail($id);
            $transfer->ensureInTransit();
            $this->arrive($transfer, $date, $user);

            return $transfer;
        }, 3);
    }

    /** La marchandise revient dans le depot qu'elle avait quitte. */
    public function cancelTransfer(string $id, string $date, User $user): InventoryTransfer
    {
        return DB::transaction(function () use ($id, $date, $user) {
            $transfer = InventoryTransfer::lockForUpdate()->findOrFail($id);
            $transfer->ensureInTransit();
            $this->unload($transfer, $transfer->from_warehouse_id, $date);
            $transfer->update(['status' => 'cancelled', 'cancelled_by' => $user->id, 'cancelled_at' => now()]);

            return $transfer;
        }, 3);
    }

    private function arrive(InventoryTransfer $transfer, string $date, User $user): void
    {
        $this->unload($transfer, $transfer->to_warehouse_id, $date);
        $transfer->update(['status' => 'received', 'received_date' => $date, 'received_by' => $user->id]);
    }

    private function unload(InventoryTransfer $transfer, string $warehouse, string $date): void
    {
        $this->ledger->lock($transfer->batches()->pluck('product_id'));

        foreach ($transfer->batches()->get() as $batch) {
            $this->ledger->arrive($batch, $warehouse, $this->source($transfer, $date));
        }
    }

    /** @return array{source_type: string, source_id: string, moved_on: string} */
    private function source(InventoryTransfer $transfer, string $date): array
    {
        return ['source_type' => 'transfer', 'source_id' => $transfer->id, 'moved_on' => $date];
    }

    /** @param  array<string, mixed>  $data */
    private function product(array $data, string $field): Product
    {
        $product = Product::with(['baseUnit', 'packagings'])->findOrFail($data['product_id']);

        if (!$product->track_inventory) {
            throw ValidationException::withMessages(["{$field}product_id" => __('validation.stock_not_tracked')]);
        }
        if (isset($data['variant_id']) && !$product->variants()->whereKey($data['variant_id'])->exists()) {
            throw ValidationException::withMessages(["{$field}variant_id" => __('validation.exists', ['attribute' => __('validation.attributes.variant_id')])]);
        }

        return $product;
    }

    /**
     * Quantite en unites de base.
     *
     * @param  array<string, mixed>  $data
     */
    private function quantity(Product $product, array $data, string $key, string $field = ''): BigDecimal
    {
        $unit = isset($data['unit_id']) ? Unit::findOrFail($data['unit_id']) : $product->baseUnit;

        try {
            return $this->units->toBase($product, (string) $data[$key], $unit);
        } catch (ApiException $error) {
            throw ValidationException::withMessages(["{$field}{$key}" => __($error->errorCode === 'PACKAGING_REQUIRED' ? 'validation.packaging_required' : 'validation.fractional_quantity')]);
        }
    }
}
