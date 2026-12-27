<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Currency;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\Trip;
use App\Models\Unit;
use App\Models\User;
use Brick\Math\BigDecimal;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Enregistrement d'un achat et de ses paiements. Tous les montants viennent d'ici, jamais du client.
 */
class PurchaseService
{
    private const CHARGES = ['discount_amount', 'tax_amount', 'shipping_cost', 'other_charges'];

    public function __construct(
        private readonly PurchaseCalculator $calculator,
        private readonly ExchangeRateService $rates,
        private readonly UnitConverter $units,
        private readonly CodeGenerator $codes,
        private readonly CostUpdater $costs,
        private readonly ReceptionService $receptions,
    ) {
    }

    /**
     * Cree ou remplace un achat. A la modification, les champs absents gardent leur valeur ; le taux aussi,
     * sauf si la devise change : corriger une date ou une quantite ne change pas le taux obtenu.
     *
     * @param  array<string, mixed>  $data
     * @param  Closure(Purchase, list<array<string, mixed>>): void  $syncItems
     */
    public function save(?string $id, array $data, User $user, Closure $syncItems): Purchase
    {
        return DB::transaction(function () use ($id, $data, $user, $syncItems) {
            $purchase = $id ? Purchase::lockForUpdate()->findOrFail($id) : new Purchase();
            $purchase->ensureEditable();
            $previousTrip = $purchase->trip_id;
            $this->costs->lockTrips($previousTrip, $data['trip_id'] ?? null);

            // Un achat deja rattache a un voyage annule depuis peut encore etre corrige
            if (($data['trip_id'] ?? null) && $data['trip_id'] !== $purchase->trip_id) {
                Trip::open($data['trip_id']);
            }

            $purchase->fill(Arr::except($data, ['items', 'exchange_rate']));

            if (isset($data['exchange_rate']) || !$purchase->exists || $purchase->isDirty('currency_id')) {
                $this->refuseCurrencyChangeOncePaid($purchase);
                $purchase->fill($this->rates->resolve(
                    Currency::findOrFail($purchase->currency_id),
                    $purchase->order_date->toDateString(),
                    $purchase->trip,
                    $data['exchange_rate'] ?? null,
                ));
            }

            $current = $purchase->items->keyBy('id')->map->only([
                'id', 'product_id', 'variant_id', 'unit_id', 'quantity', 'quantity_base', 'unit_price', 'price_basis',
                'discount_percentage', 'discount_amount', 'notes',
            ])->all();
            $items = isset($data['items']) ? $this->withBaseQuantities($data['items'], $current) : array_values($current);
            $result = $this->calculator->calculate($items, $this->charges($data, $purchase), $purchase->exchange_rate);

            if (!$purchase->exists) {
                $purchase->code ??= $this->codes->next(Purchase::class, 'PUR');
                $purchase->created_by = $user->id;
            }
            $purchase->fill($result['totals']);
            $this->settle($purchase);
            $purchase->save();
            $syncItems($purchase, $result['items']);
            $this->followTrip($purchase, $previousTrip);

            return $purchase;
        }, 3);
    }

    /**
     * @param  array{status: string, received_date?: ?string, reason?: ?string}  $data
     */
    public function changeStatus(string $id, array $data, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $data, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);
            $status = $data['status'];

            // Ces deux changements passent par le stock
            if ($status === 'received') {
                return $this->receptions->receive($id, $data, $user);
            }
            if ($status === 'ordered' && in_array($purchase->status, ['partial', 'received'], true)) {
                return $this->receptions->cancelAll($id, $data['reason'] ?? null, $user);
            }

            if (!in_array($status, Purchase::TRANSITIONS[$purchase->status], true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', "A purchase cannot go from {$purchase->status} to {$status}.");
            }
            if ($status === 'cancelled' && $purchase->payments()->valid()->exists()) {
                throw new ApiException(409, 'HAS_PAYMENTS', 'Cancel the payments of this purchase first.');
            }

            $cancelled = $status === 'cancelled';
            $purchase->update([
                'status' => $status,
                'cancelled_at' => $cancelled ? now() : null,
                'cancelled_by' => $cancelled ? $user->id : null,
                'cancel_reason' => $cancelled ? $data['reason'] : null,
            ]);
            $this->costs->refresh([$purchase->trip_id], [$purchase->id]);

            return $purchase;
        }, 3);
    }

    /**
     * Paiement partiel ou total. Verse dans une autre devise, il se deduit du montant convenu avec le
     * fournisseur (settled_amount), que seul l'acheteur connait.
     *
     * @param  array<string, mixed>  $data
     */
    public function pay(string $id, array $data, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $data, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);

            if (!in_array($purchase->status, Purchase::COMMITTED, true)) {
                throw new ApiException(409, 'PURCHASE_NOT_ORDERED', 'Only an ordered or received purchase can be paid.');
            }

            $sameCurrency = $data['currency_id'] === $purchase->currency_id;
            $settled = BigDecimal::of($sameCurrency ? $data['amount'] : $data['settled_amount'] ?? throw ValidationException::withMessages([
                'settled_amount' => __('validation.required', ['attribute' => __('validation.attributes.settled_amount')]),
            ]));

            if ($settled->isGreaterThan($purchase->balance_due)) {
                throw ValidationException::withMessages([$sameCurrency ? 'amount' : 'settled_amount' => __('validation.payment_too_large')]);
            }

            $rate = $this->rates->resolve(Currency::findOrFail($data['currency_id']), $data['payment_date'], $purchase->trip, $data['exchange_rate'] ?? null)['exchange_rate'];

            $purchase->payments()->create([
                ...Arr::only($data, ['payment_method_id', 'currency_id', 'amount', 'payment_date', 'reference', 'notes']),
                'exchange_rate' => $rate,
                'amount_dzd' => (string) $this->rates->amount(BigDecimal::of($data['amount'])->multipliedBy($rate)),
                'settled_amount' => (string) $settled,
                'created_by' => $user->id,
            ]);
            $this->settle($purchase);
            $purchase->save();

            return $purchase;
        });
    }

    public function cancelPayment(string $id, string $payment, string $reason, User $user): Purchase
    {
        return DB::transaction(function () use ($id, $payment, $reason, $user) {
            $purchase = Purchase::lockForUpdate()->findOrFail($id);
            /** @var PurchasePayment $payment */
            $payment = $purchase->payments()->findOrFail($payment);

            if ($payment->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This payment is already cancelled.');
            }

            $payment->update(['cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);
            $this->settle($purchase);
            $purchase->save();

            return $purchase;
        });
    }

    /** Les depenses propres a l'achat changent de voyage avec lui, puis toutes sont repartagees. */
    private function followTrip(Purchase $purchase, ?string $previousTrip): void
    {
        if ($previousTrip !== $purchase->trip_id) {
            $purchase->expenses()->each(fn (Expense $expense) => $expense->update(['trip_id' => $purchase->trip_id]));
        }
        $this->costs->refresh([$previousTrip, $purchase->trip_id], [$purchase->id]);
    }

    /** Paye et reste a payer, recalcules depuis les paiements valides. */
    private function settle(Purchase $purchase): void
    {
        $paid = $purchase->exists
            ? $purchase->payments()->valid()->reorder()->toBase()->selectRaw('coalesce(sum(settled_amount), 0) as settled, coalesce(sum(amount_dzd), 0) as dzd')->first()
            : (object) ['settled' => '0', 'dzd' => '0'];
        $balance = BigDecimal::of($purchase->total_amount)->minus($paid->settled);

        if ($balance->isNegative()) {
            throw ValidationException::withMessages(['items' => __('validation.total_below_paid')]);
        }

        $purchase->fill([
            'paid_amount' => $paid->settled,
            'paid_amount_dzd' => $paid->dzd,
            'balance_due' => (string) $balance,
            'balance_due_dzd' => (string) $this->rates->amount($balance->multipliedBy($purchase->exchange_rate)),
        ]);
    }

    private function refuseCurrencyChangeOncePaid(Purchase $purchase): void
    {
        if ($purchase->exists && $purchase->isDirty('currency_id') && $purchase->payments()->valid()->exists()) {
            throw new ApiException(409, 'HAS_PAYMENTS', 'Cancel the payments of this purchase before changing its currency.');
        }
    }

    /**
     * Quantites en unites de base, avec le conditionnement du produit au moment de la saisie. Une ligne
     * inchangee garde sa quantite, meme si le conditionnement du produit a change depuis.
     *
     * @param  list<array<string, mixed>>  $items
     * @param  array<string, array<string, mixed>>  $current  lignes deja enregistrees, par identifiant
     * @return list<array<string, mixed>>
     */
    private function withBaseQuantities(array $items, array $current): array
    {
        $products = Product::withTrashed()->with(['baseUnit', 'packagings', 'variants'])->findMany(array_column($items, 'product_id'))->keyBy('id');
        $units = Unit::findMany(array_column($items, 'unit_id'))->keyBy('id');

        foreach ($items as $index => &$item) {
            $product = $products[$item['product_id']];
            $item['price_basis'] ??= 'unit';

            if (isset($item['variant_id']) && !$product->variants()->withTrashed()->whereKey($item['variant_id'])->exists()) {
                throw ValidationException::withMessages(["items.{$index}.variant_id" => __('validation.exists', ['attribute' => __('validation.attributes.variant_id')])]);
            }

            $before = $current[$item['id'] ?? ''] ?? null;

            if ($before && $before['product_id'] === $item['product_id'] && $before['unit_id'] === $item['unit_id']
                && BigDecimal::of($item['quantity'])->isEqualTo($before['quantity'])) {
                $item['quantity_base'] = $before['quantity_base'];

                continue;
            }

            try {
                $item['quantity_base'] = (string) $this->units->toBase($product, (string) $item['quantity'], $units[$item['unit_id']]);
            } catch (ApiException $error) {
                // L'erreur se montre sur la ligne concernee, pas en tete du formulaire
                throw ValidationException::withMessages(["items.{$index}.quantity" => __($error->errorCode === 'PACKAGING_REQUIRED' ? 'validation.packaging_required' : 'validation.fractional_quantity')]);
            }
            if (BigDecimal::of($item['quantity_base'])->isZero()) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => __('validation.fractional_quantity')]);
            }
        }

        return $items;
    }

    /** @return array<string, mixed> */
    private function charges(array $data, ?Purchase $purchase = null): array
    {
        return array_combine(self::CHARGES, array_map(
            fn (string $field) => array_key_exists($field, $data) ? $data[$field] : $purchase?->$field,
            self::CHARGES,
        ));
    }
}
