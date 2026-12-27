<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Support\InvoiceSettings;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Ce qui s'imprime sur une facture, un avoir, un devis ou un bon de livraison. Une facture enregistre ce
 * contenu : changer ensuite d'adresse, de logo ou le nom d'un produit ne change pas les factures deja faites.
 */
class InvoiceContent
{
    /** @return array<string, mixed> */
    public function ofSale(Sale $sale): array
    {
        $sale->loadMissing(['customer', 'items.product.baseUnit', 'items.variant', 'items.unit']);

        return [
            ...$this->header($sale),
            'due_date' => $sale->due_date?->toDateString(),
            'lines' => $sale->items->map(fn ($item) => [
                'code' => $item->product->code,
                'name' => $item->product->name,
                'variant' => $item->variant?->name,
                'quantity' => $item->quantity,
                'unit' => $item->unit->symbol,
                // « 10 cartons », soit 400 pieces
                'pieces' => $item->unit_id === $item->product->base_unit_id ? null : $item->quantity_base,
                'piece_unit' => $item->product->baseUnit->symbol,
                'unit_price' => (string) $this->gross($item)->dividedBy($item->quantity, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
                'discount' => (string) $this->gross($item)->minus($item->line_total),
                'total' => $item->line_total,
            ])->all(),
            'subtotal' => $sale->subtotal,
            'discount' => $sale->discount_amount,
            'shipping' => $sale->shipping_cost,
            'tax' => $sale->tax_amount,
            'total' => $sale->total_amount,
            // Retours deja faits au jour de la facture
            'returned' => $sale->returned_amount,
            'paid' => $sale->paid_amount,
            'balance' => $sale->balance_due,
        ];
    }

    /** @return array<string, mixed> */
    public function ofReturn(SaleReturn $return, Invoice $original): array
    {
        $return->loadMissing(['items.item.product.baseUnit', 'items.item.variant']);

        return [
            ...$this->header($return->sale),
            'original' => ['number' => $original->number, 'date' => $original->invoice_date->toDateString()],
            'return' => ['code' => $return->code, 'date' => $return->return_date->toDateString()],
            // Remise globale et taxe comprises : c'est ce que le client recupere
            'lines' => $return->items->map(fn ($line) => [
                'code' => $line->item->product->code,
                'name' => $line->item->product->name,
                'variant' => $line->item->variant?->name,
                'quantity' => $line->quantity,
                'unit' => $line->item->product->baseUnit->symbol,
                'total' => $line->amount,
            ])->all(),
            'total' => $return->amount,
        ];
    }

    /** @return array<string, mixed> */
    private function header(Sale $sale): array
    {
        $settings = InvoiceSettings::get();
        $seller = array_intersect_key($settings, array_flip(InvoiceSettings::IDENTITY));

        return [
            'seller' => [...$seller, 'legal_name' => $seller['legal_name'] ?: app('current_workspace')->name],
            'logo' => $settings['logo_path'],
            'footer' => $settings['footer'],
            'tax_label' => $settings['tax_label'],
            'customer' => $sale->customer?->only(['code', 'name', 'address', 'city', 'phone', 'email', 'tax_id']),
            'sale' => ['code' => $sale->code, 'date' => $sale->sale_date->toDateString()],
        ];
    }

    /** Montant de la ligne avant sa remise. */
    private function gross($item): BigDecimal
    {
        $price = BigDecimal::of($item->unit_price);
        $gross = match ($item->price_basis) {
            'total' => $price,
            'base' => $price->multipliedBy($item->quantity_base),
            default => $price->multipliedBy($item->quantity),
        };

        return $gross->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);
    }
}
