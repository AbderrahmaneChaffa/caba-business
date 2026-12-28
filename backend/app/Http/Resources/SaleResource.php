<?php

namespace App\Http\Resources;

use App\Models\Invoice;
use App\Models\Sale;
use App\Support\Margin;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Sale */
class SaleResource extends JsonResource
{
    private const RELATIONS = [
        'customer', 'warehouse', 'marketOrder', 'createdBy', 'cancelledBy', 'invoice', 'returns.creditNote',
        'items.product.baseUnit', 'items.product.packagings.unit', 'items.product.variants', 'items.variant', 'items.unit',
        'payments.method', 'payments.createdBy', 'payments.cancelledBy',
        'returns.warehouse', 'returns.createdBy', 'returns.cancelledBy', 'returns.items.item.product.baseUnit', 'returns.items.item.variant',
    ];

    /** La vente relue avec tout ce que montre sa page. */
    public static function detailed(Sale $sale): self
    {
        return new self($sale->refresh()->load([
            ...self::RELATIONS,
            ...(request()->user()->seesCosts() ? ['items.batches.purchaseItem.purchase'] : []),
        ]));
    }

    public function toArray(Request $request): array
    {
        $isConfirmed = $this->status === 'confirmed';

        return [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            // Une vente de Caba Market suit sa commande
            'next_statuses' => $this->source === 'market' ? [] : Sale::TRANSITIONS[$this->status],
            'is_editable' => $this->isEditable(),
            'source' => $this->source,
            'market_order' => $this->whenLoaded('marketOrder', fn () => $this->marketOrder?->only(['id', 'number', 'status'])),
            'payment_status' => $isConfirmed ? $this->paymentStatus() : null,
            'is_overdue' => $this->isOverdue(now(app('current_workspace')->timezone)->toDateString()),
            'customer_id' => $this->customer_id,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer?->only(['id', 'code', 'name', 'phone', 'email'])),
            'warehouse_id' => $this->warehouse_id,
            'warehouse' => $this->whenLoaded('warehouse', fn () => $this->warehouse?->only(['id', 'code', 'name'])),
            'sale_date' => $this->sale_date->toDateString(),
            'due_date' => $this->due_date?->toDateString(),
            'subtotal' => $this->subtotal,
            'discount_amount' => $this->discount_amount,
            'tax_amount' => $this->tax_amount,
            'shipping_cost' => $this->shipping_cost,
            'total_amount' => $this->total_amount,
            'returned_amount' => $this->returned_amount,
            'paid_amount' => $this->paid_amount,
            // Negatif : a rendre au client
            'balance_due' => $this->balance_due,
            'invoice' => $this->whenLoaded('invoice', fn () => $this->invoice ? $this->piece($this->invoice) : null),
            'items_count' => $this->whenCounted('items'),
            'items' => SaleItemResource::collection($this->whenLoaded('items')),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($payment) => [
                'id' => $payment->id,
                'type' => $payment->type,
                'payment_date' => $payment->payment_date->toDateString(),
                'method' => new PaymentMethodResource($payment->method),
                'amount' => $payment->amount,
                'reference' => $payment->reference,
                'notes' => $payment->notes,
                'created_by' => $payment->createdBy?->name,
                'cancelled_at' => $payment->cancelled_at,
                'cancelled_by' => $payment->cancelledBy?->name,
                'cancel_reason' => $payment->cancel_reason,
            ])),
            'returns' => $this->whenLoaded('returns', fn () => $this->returns->map(fn ($return) => [
                'id' => $return->id,
                'code' => $return->code,
                'return_date' => $return->return_date->toDateString(),
                'reason' => $return->reason,
                'notes' => $return->notes,
                'warehouse' => $return->warehouse->only(['id', 'code', 'name']),
                'amount' => $return->amount,
                'credit_note' => $return->creditNote ? $this->piece($return->creditNote) : null,
                'items' => $return->items->map(fn ($line) => [
                    'sale_item_id' => $line->sale_item_id,
                    // Une ligne peut avoir disparu de la vente apres l'annulation de son retour
                    'product' => $line->item ? [...$line->item->product->only(['id', 'code', 'name']), 'base_unit' => new UnitResource($line->item->product->baseUnit)] : null,
                    'variant' => $line->item?->variant?->only(['id', 'code', 'name']),
                    'quantity' => $line->quantity,
                    'restock' => $line->restock,
                    'amount' => $line->amount,
                ]),
                'created_by' => $return->createdBy?->name,
                'cancelled_at' => $return->cancelled_at,
                'cancelled_by' => $return->cancelledBy?->name,
                'cancel_reason' => $return->cancel_reason,
            ])),
            // Retours deduits ; ni la taxe ni la livraison n'entrent dans la marge
            $this->mergeWhen($isConfirmed && $request->user()->seesCosts(), function () {
                $revenue = BigDecimal::of($this->revenue)->minus($this->returned_revenue);
                $cost = BigDecimal::of($this->total_cogs)->minus($this->returned_cost);

                return ['revenue' => (string) $revenue, 'cost_of_goods' => (string) $cost, ...Margin::of($revenue, $cost)];
            }),
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy?->name),
            'cancel_reason' => $this->cancel_reason,
        ];
    }

    /** @return array<string, mixed> */
    private function piece(Invoice $invoice): array
    {
        return ['id' => $invoice->id, 'number' => $invoice->number, 'invoice_date' => $invoice->invoice_date->toDateString(), 'sent_at' => $invoice->sent_at];
    }
}
