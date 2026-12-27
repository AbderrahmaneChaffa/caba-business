<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleItemBatch;
use App\Models\SaleReturn;
use App\Models\SaleReturnItem;
use App\Models\User;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Marchandise rendue par un client. Chaque piece revient au cout auquel elle etait sortie : le profit perdu
 * est exactement celui qu'elle avait rapporte. Une piece perdue ne revient pas en stock et son cout reste
 * a la charge de la vente.
 */
class SaleReturnService
{
    public function __construct(
        private readonly SaleService $sales,
        private readonly LineQuantities $quantities,
        private readonly CodeGenerator $codes,
        private readonly StockService $stock,
        private readonly StockLedger $ledger,
    ) {
    }

    /** @param  array<string, mixed>  $data  return_date, reason, notes, warehouse_id, items [sale_item_id, quantity, unit_id, restock], refund */
    public function create(string $id, array $data, User $user): Sale
    {
        return DB::transaction(function () use ($id, $data, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($id);
            $sale->ensureConfirmed();

            if ($data['return_date'] < $sale->sale_date->toDateString()) {
                throw ValidationException::withMessages(['return_date' => __('validation.return_before_sale')]);
            }
            $items = $sale->items()->with(['product.baseUnit', 'batches'])->get()->keyBy('id');
            $warehouse = $this->stock->warehouse($data['warehouse_id'] ?? null);
            $return = new SaleReturn([
                'id' => (string) Str::uuid(),
                'warehouse_id' => $warehouse->id, 'code' => $this->codes->next(SaleReturn::class, 'RET'), 'created_by' => $user->id,
                'return_date' => $data['return_date'], 'reason' => $data['reason'], 'notes' => $data['notes'] ?? null,
            ]);
            $return->sale_id = $sale->id;
            $this->ledger->lock($items->pluck('product_id'));

            $lines = [];
            foreach ($this->asked($items, $data['items']) as [$item, $quantity, $isRestocked]) {
                $lines[] = $this->line($return, $item, $quantity, $isRestocked);
            }
            $sum = fn (string $column) => (string) array_reduce($lines, fn (BigDecimal $total, array $line) => $total->plus($line['values'][$column]), BigDecimal::zero());
            $return->fill(['amount' => $sum('amount'), 'revenue' => $sum('revenue'), 'cost' => $sum('cost')])->save();

            foreach ($lines as $line) {
                $return->items()->create($line['values'])->batches()->createMany($line['batches']);
            }
            $this->sales->settle($sale);

            if ($data['refund'] ?? null) {
                $this->sales->record($sale, ['payment_date' => $data['return_date'], ...$data['refund'], 'type' => 'refund'], $user, 'refund.');
            }

            return $sale;
        }, 3);
    }

    /** Le client garde finalement la marchandise : possible tant qu'elle est encore en stock. */
    public function cancel(string $id, string $return, string $reason, User $user): Sale
    {
        return DB::transaction(function () use ($id, $return, $reason, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($id);
            /** @var SaleReturn $return */
            $return = $sale->returns()->with(['items.batches.part', 'items.batches.batch', 'items.item'])->findOrFail($return);

            if ($return->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This return is already cancelled.');
            }
            if ($return->creditNote()->exists()) {
                throw new ApiException(409, 'HAS_INVOICE', 'Cancel the credit note of this return first.');
            }
            $this->ledger->lock($return->items->pluck('item.product_id'));

            foreach ($return->items as $line) {
                foreach ($line->batches as $given) {
                    $quantity = BigDecimal::of($given->quantity);

                    if ($given->batch) {
                        // Le lot a pu changer avec la ligne precedente du meme bon
                        $this->ledger->takeBack($given->part, $given->batch->refresh(), $quantity, [
                            'source_type' => 'return', 'source_id' => $return->id, 'moved_on' => now(app('current_workspace')->timezone)->toDateString(), 'reason' => $reason,
                        ]);
                    }
                    $this->markReturned($given->part, $quantity->negated());
                }
                $this->markReturned($line->item, BigDecimal::of($line->quantity)->negated());
                // La vente peut alors etre rouverte ou annulee
                $line->batches()->delete();
            }
            $return->update(['cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);
            $this->sales->settle($sale);

            return $sale;
        }, 3);
    }

    /**
     * @param  Collection<string, SaleItem>  $items
     * @param  list<array<string, mixed>>  $asked
     * @return list<array{SaleItem, BigDecimal, bool}>
     */
    private function asked(Collection $items, array $asked): array
    {
        $lines = [];

        foreach ($asked as $index => $line) {
            $item = $items->get($line['sale_item_id'])
                ?? throw ValidationException::withMessages(["items.{$index}.sale_item_id" => __('validation.exists', ['attribute' => __('validation.attributes.items.*.product_id')])]);
            $quantity = $this->quantities->part($item, $line, $item->returnable(), $index, 'return_too_large');

            if ($quantity->isPositive()) {
                $lines[] = [$item, $quantity, $line['restock'] ?? true];
            }
        }

        return $lines ?: throw ValidationException::withMessages(['items' => __('validation.nothing_returned')]);
    }

    /** @return array{values: array<string, mixed>, batches: list<array<string, mixed>>} */
    private function line(SaleReturn $return, SaleItem $item, BigDecimal $quantity, bool $isRestocked): array
    {
        $revenue = $this->share($item, 'revenue', $quantity, $item->revenue);
        $withTax = $this->share($item, 'amount', $quantity, (string) BigDecimal::of($item->revenue)->plus($item->tax_amount));
        [$left, $cost, $batches] = [$quantity, BigDecimal::zero(), []];

        // Les dernieres sorties reviennent d'abord : la premiere piece vendue reste vendue au cout du premier lot
        foreach ($item->batches->reverse() as $part) {
            $taken = BigDecimal::min($left, $part->returnable());

            if (!$taken->isPositive()) {
                continue;
            }
            $batch = $isRestocked ? $this->ledger->giveBack($part, $taken, $return->warehouse_id, [
                'source_type' => 'return', 'source_id' => $return->id, 'moved_on' => $return->return_date->toDateString(), 'reason' => $return->reason,
            ]) : null;
            $cost = $isRestocked ? $cost->plus($taken->multipliedBy($part->unit_cost)->toScale(6, RoundingMode::HalfEven)) : $cost;
            $batches[] = ['sale_item_batch_id' => $part->id, 'batch_id' => $batch?->id, 'quantity' => (string) $taken];
            $this->markReturned($part, $taken);
            $left = $left->minus($taken);
        }
        if ($isRestocked && !$batches) {
            $cost = $this->share($item, 'cost', $quantity, (string) $item->total_cost); // stock non suivi
        }
        $this->markReturned($item, $quantity);

        return [
            'values' => ['sale_item_id' => $item->id, 'quantity' => (string) $quantity, 'restock' => $isRestocked, 'amount' => (string) $withTax, 'revenue' => (string) $revenue, 'cost' => (string) $cost],
            'batches' => $batches,
        ];
    }

    /**
     * Part exacte d'un montant de la ligne : ce que valent toutes les pieces rendues jusqu'ici, moins ce qui a
     * deja ete rendu. Le dernier retour prend donc le reste, au millionieme pres.
     */
    private function share(SaleItem $item, string $column, BigDecimal $quantity, string $amount): BigDecimal
    {
        $already = SaleReturnItem::where('sale_item_id', $item->id)
            ->whereIn('sale_return_id', SaleReturn::valid()->select('id'))->sum($column);

        return BigDecimal::max(0, BigDecimal::of($amount)->multipliedBy($quantity->plus($item->quantity_returned))
            ->dividedBy($item->quantity_base, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven)->minus($already));
    }

    /** Hors journal : le bon de retour y figure deja. */
    private function markReturned(SaleItem|SaleItemBatch $row, BigDecimal $quantity): void
    {
        $row->quantity_returned = (string) $quantity->plus($row->quantity_returned);
        $row->newQuery()->whereKey($row->id)->toBase()->update(['quantity_returned' => $row->quantity_returned]);
        $row->syncOriginalAttribute('quantity_returned');
    }
}
