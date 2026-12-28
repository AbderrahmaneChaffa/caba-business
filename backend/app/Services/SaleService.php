<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Market\OrderRefunds;
use App\Models\PurchaseItem;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleItemBatch;
use App\Models\SalePayment;
use App\Models\User;
use App\Models\Warehouse;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Ventes et paiements des clients. Tous les montants viennent d'ici, jamais du client.
 *
 * Verrous : la vente, puis sa commande Caba Market s'il y en a une, l'espace (codes), les produits (StockLedger).
 */
class SaleService
{
    private const CHARGES = ['discount_amount', 'tax_amount', 'shipping_cost'];

    public function __construct(
        private readonly TotalsCalculator $calculator,
        private readonly LineQuantities $quantities,
        private readonly CodeGenerator $codes,
        private readonly StockService $stock,
        private readonly StockLedger $ledger,
        private readonly OrderRefunds $refunds,
    ) {
    }

    /**
     * Cree ou remplace un brouillon ; « status: confirmed » le confirme dans la foulee, avec un paiement
     * si « payment » est donne. A la modification, les champs absents gardent leur valeur.
     *
     * @param  array<string, mixed>  $data
     * @param  Closure(Sale, list<array<string, mixed>>): void  $syncItems
     */
    public function save(?string $id, array $data, User $user, Closure $syncItems): Sale
    {
        return DB::transaction(function () use ($id, $data, $user, $syncItems) {
            $sale = $id ? Sale::lockForUpdate()->findOrFail($id) : new Sale();
            $sale->ensureEditable();
            $sale->fill(Arr::except($data, ['items', 'status', 'payment']));

            $current = $sale->items->keyBy('id')->map->only([
                'id', 'product_id', 'variant_id', 'unit_id', 'quantity', 'quantity_base', 'unit_price', 'price_basis',
                'discount_percentage', 'discount_amount', 'notes',
            ])->all();
            $items = isset($data['items']) ? $this->quantities->resolve($data['items'], $current) : array_values($current);
            $result = $this->calculator->calculate($items, [...$sale->only(self::CHARGES), 'other_charges' => null], '1');

            if (!$sale->exists) {
                $sale->code ??= $this->codes->next(Sale::class, 'VTE');
                $sale->created_by = $user->id;
            }
            $sale->fill($result['totals']);
            $sale->revenue = (string) BigDecimal::of($sale->subtotal)->minus($sale->discount_amount);
            $this->settle($sale);
            $syncItems($sale, $this->withRevenue($result['items'], $sale));

            if (($data['status'] ?? 'draft') === 'confirmed') {
                try {
                    $this->confirm($sale, $data['payment'] ?? null, $user);
                } catch (ApiException $error) {
                    // Il manque du stock : montre sur la ligne concernee du formulaire
                    throw $error->errorCode !== 'INSUFFICIENT_STOCK' ? $error : ValidationException::withMessages([
                        "items.{$error->details['line']}.quantity" => StockLedger::shortage($error),
                    ]);
                }
            }

            return $sale;
        }, 3);
    }

    /**
     * @param  array{status: string, reason?: ?string, payment?: ?array<string, mixed>}  $data
     * @param  bool  $byOrder  demande par la commande Caba Market dont vient la vente (OrderService)
     */
    public function changeStatus(string $id, array $data, User $user, bool $byOrder = false): Sale
    {
        return DB::transaction(function () use ($id, $data, $user, $byOrder) {
            $sale = Sale::lockForUpdate()->findOrFail($id);
            $status = $data['status'];

            // Sinon la commande resterait en cours alors que ses pieces sont revenues en stock
            if ($sale->source === 'market' && !$byOrder) {
                throw new ApiException(409, 'MARKET_SALE', 'This sale comes from a Caba Market order: change the order instead.');
            }

            if (!in_array($status, Sale::TRANSITIONS[$sale->status], true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', "A sale cannot go from {$sale->status} to {$status}.");
            }
            if ($status === 'confirmed') {
                $this->confirm($sale, $data['payment'] ?? null, $user);

                return $sale;
            }
            if ($sale->status === 'confirmed') {
                $this->withdrawConfirmation($sale, $data['reason'] ?? null);
            }
            $cancelled = $status === 'cancelled';
            $sale->update([
                'status' => $status,
                'cancelled_at' => $cancelled ? now() : null,
                'cancelled_by' => $cancelled ? $user->id : null,
                'cancel_reason' => $cancelled ? $data['reason'] : null,
            ]);

            return $sale;
        }, 3);
    }

    /**
     * Argent recu du client, ou rendu (« refund »). Un remboursement ne depasse jamais ce que l'entreprise
     * lui doit apres un retour.
     *
     * @param  array<string, mixed>  $data
     */
    public function pay(string $id, array $data, User $user): Sale
    {
        return DB::transaction(function () use ($id, $data, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($id);
            $sale->ensureConfirmed();
            $this->record($sale, $data, $user);

            return $sale;
        });
    }

    public function cancelPayment(string $id, string $payment, string $reason, User $user): Sale
    {
        return DB::transaction(function () use ($id, $payment, $reason, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($id);
            /** @var SalePayment $payment */
            $payment = $sale->payments()->findOrFail($payment);

            if ($payment->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This payment is already cancelled.');
            }
            if ($payment->type === 'payment' && BigDecimal::of($sale->paid_amount)->isLessThan($payment->amount)) {
                throw new ApiException(409, 'HAS_REFUNDS', 'Part of this payment was refunded: cancel the refund first.');
            }
            $payment->update(['cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);
            $this->settle($sale);

            return $sale;
        });
    }

    /**
     * Paiement ou remboursement d'une vente deja verrouillee.
     *
     * @param  array<string, mixed>  $data
     */
    public function record(Sale $sale, array $data, User $user, string $field = ''): void
    {
        $isRefund = ($data['type'] ?? 'payment') === 'refund';
        $maximum = $isRefund ? BigDecimal::of($sale->balance_due)->negated() : BigDecimal::of($sale->balance_due);

        if (BigDecimal::of($data['amount'])->isGreaterThan($maximum)) {
            throw ValidationException::withMessages(["{$field}amount" => __($isRefund ? 'validation.refund_too_large' : 'validation.payment_too_large')]);
        }
        $sale->payments()->create([
            ...Arr::only($data, ['payment_method_id', 'amount', 'payment_date', 'reference', 'notes']),
            'type' => $isRefund ? 'refund' : 'payment',
            'currency_id' => $sale->currency_id,
            'amount_dzd' => $data['amount'],
            'created_by' => $user->id,
        ]);
        $this->settle($sale);
    }

    /** Paye, rendu, reste a payer et marge, recalcules depuis les paiements et les retours valides. */
    public function settle(Sale $sale): void
    {
        $paid = BigDecimal::zero();
        $returned = (object) ['amount' => '0', 'revenue' => '0', 'cost' => '0'];

        if ($sale->exists) {
            $paid = BigDecimal::of($sale->payments()->valid()->reorder()->toBase()
                ->selectRaw("coalesce(sum(case type when 'refund' then -amount else amount end), 0) as paid")->value('paid'));
            $returned = $sale->returns()->valid()->reorder()->toBase()
                ->selectRaw('coalesce(sum(amount), 0) as amount, coalesce(sum(revenue), 0) as revenue, coalesce(sum(cost), 0) as cost')->first();
        }
        $balance = BigDecimal::of($sale->total_amount)->minus($returned->amount)->minus($paid);
        $isConfirmed = $sale->status === 'confirmed';

        $sale->fill([
            'paid_amount' => (string) $paid, 'paid_amount_dzd' => (string) $paid,
            'balance_due' => (string) $balance, 'balance_due_dzd' => (string) $balance,
            'returned_amount' => $returned->amount, 'returned_revenue' => $returned->revenue, 'returned_cost' => $returned->cost,
            'gross_profit' => $isConfirmed ? (string) BigDecimal::of($sale->revenue)->minus($returned->revenue)->minus($sale->total_cogs)->plus($returned->cost) : '0',
        ])->save();

        if ($sale->source === 'market') {
            $this->refunds->follow($sale);
        }
    }

    /**
     * Sort les pieces du stock et fige leur cout, puis enregistre le paiement recu sur-le-champ.
     *
     * @param  array<string, mixed>|null  $payment
     */
    private function confirm(Sale $sale, ?array $payment, User $user): void
    {
        $items = $sale->items()->with('product')->get();

        if ($items->isEmpty()) {
            throw ValidationException::withMessages(['items' => __('validation.sale_without_items')]);
        }
        $sale->warehouse_id = $this->stock->warehouse($sale->warehouse_id)->id;
        $this->ledger->lock($items->pluck('product_id'));
        $cogs = BigDecimal::zero();

        foreach ($items as $index => $item) {
            $cost = $item->product->track_inventory ? $this->ship($sale, $item, $index) : $this->costWithoutStock($item);
            $this->saveCost($item, $cost);
            $cogs = $cogs->plus($cost);
        }
        $sale->fill(['status' => 'confirmed', 'approved_by' => $user->id, 'approved_at' => now(), 'total_cogs' => (string) $cogs]);
        $this->settle($sale);

        if ($payment) {
            $this->record($sale, ['payment_date' => $sale->sale_date->toDateString(), ...$payment], $user, 'payment.');
        }
        // Un credit accorde a personne ne se recupere jamais
        if (!$sale->customer_id && BigDecimal::of($sale->balance_due)->isPositive()) {
            throw ValidationException::withMessages(['customer_id' => __('validation.credit_needs_customer')]);
        }
    }

    /** @return BigDecimal cout des pieces sorties */
    private function ship(Sale $sale, SaleItem $item, int $index): BigDecimal
    {
        try {
            $parts = $this->ledger->withdraw($item->product, $item->variant_id, $sale->warehouse_id, BigDecimal::of($item->quantity_base), 'out', $this->source($sale, $sale->sale_date->toDateString()));
        } catch (ApiException $error) {
            throw new ApiException($error->status, $error->errorCode, $error->getMessage(), [...$error->details, 'line' => $index]);
        }

        foreach ($parts as $position => $part) {
            $item->batches()->create([
                'batch_id' => $part['batch']->id,
                'purchase_item_id' => $part['batch']->purchase_item_id ?? $part['batch']->origin_purchase_item_id,
                'quantity' => (string) $part['quantity'],
                'unit_cost' => $part['batch']->unit_cost,
                'total_cost' => (string) $part['cost'],
                'position' => $position,
            ]);
        }

        return $parts->reduce(fn (BigDecimal $sum, array $part) => $sum->plus($part['cost']), BigDecimal::zero());
    }

    /** Stock non suivi : dernier cout de revient connu, ou zero pour un service qui ne s'achete pas. */
    private function costWithoutStock(SaleItem $item): BigDecimal
    {
        $unitCost = PurchaseItem::where('product_id', $item->product_id)->whereNotNull('landed_cost_per_unit_dzd')
            ->whereHas('purchase', fn ($purchase) => $purchase->committed())
            ->latest('updated_at')->value('landed_cost_per_unit_dzd') ?? '0';

        return BigDecimal::of($unitCost)->multipliedBy($item->quantity_base)->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);
    }

    /** Remet tout en stock : la vente redevient modifiable, ou n'a plus d'effet. */
    private function withdrawConfirmation(Sale $sale, ?string $reason): void
    {
        $sale->ensureNotInvoiced();

        if ($sale->payments()->valid()->exists()) {
            throw new ApiException(409, 'HAS_PAYMENTS', 'Cancel the payments of this sale first.');
        }
        if ($sale->returns()->valid()->exists()) {
            throw new ApiException(409, 'HAS_RETURNS', 'Cancel the returns of this sale first.');
        }
        // Un depot ferme depuis ne recoit plus rien
        $warehouse = Warehouse::whereKey($sale->warehouse_id)->where('is_active', true)->value('id') ?? $this->stock->warehouse()->id;
        $items = $sale->items()->with('batches')->get();
        $this->ledger->lock($items->pluck('product_id'));

        foreach ($items as $item) {
            foreach ($item->batches as $part) {
                $this->ledger->giveBack($part, BigDecimal::of($part->quantity), $warehouse, $this->source($sale, now(app('current_workspace')->timezone)->toDateString(), $reason));
            }
            SaleItemBatch::where('sale_item_id', $item->id)->delete();
            $this->saveCost($item, null);
        }
        $sale->fill(['status' => 'draft', 'approved_by' => null, 'approved_at' => null, 'total_cogs' => '0']);
        $this->settle($sale);
    }

    /** Hors journal : les mouvements de stock gardent deja la trace de chaque cout. */
    private function saveCost(SaleItem $item, ?BigDecimal $cost): void
    {
        SaleItem::whereKey($item->id)->toBase()->update([
            'total_cost' => $cost?->toScale(ExchangeRateService::AMOUNT_SCALE),
            'unit_cost' => $cost?->dividedBy($item->quantity_base, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
        ]);
    }

    /**
     * Part de chaque ligne dans le chiffre d'affaires (remise globale deduite) et dans la taxe.
     *
     * @param  list<array<string, mixed>>  $items
     * @return list<array<string, mixed>>
     */
    private function withRevenue(array $items, Sale $sale): array
    {
        if (!$items) {
            return [];
        }
        [$values, $quantities] = [array_column($items, 'line_total'), array_column($items, 'quantity_base')];
        $revenues = Allocator::splitByValue(BigDecimal::of($sale->revenue), $values, $quantities);
        $taxes = Allocator::splitByValue(BigDecimal::of($sale->tax_amount), $values, $quantities);

        return array_map(fn (array $item, BigDecimal $revenue, BigDecimal $tax) => [...$item, 'revenue' => (string) $revenue, 'tax_amount' => (string) $tax], $items, $revenues, $taxes);
    }

    /** @return array{source_type: string, source_id: string, moved_on: string, reason: ?string} */
    private function source(Sale $sale, string $date, ?string $reason = null): array
    {
        return ['source_type' => 'sale', 'source_id' => $sale->id, 'moved_on' => $date, 'reason' => $reason];
    }
}
