<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Sale;
use App\Support\FrenchNumber;
use App\Support\PdfDocument;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\Storage;

/** Facture, avoir, devis ou bon de livraison en PDF, en francais, en arabe ou en anglais. */
class InvoicePdf
{
    public function __construct(private readonly InvoiceContent $content)
    {
    }

    public function ofInvoice(Invoice $invoice): string
    {
        return $this->render($invoice->kind, $invoice->language, $invoice->content, [
            'number' => $invoice->number, 'date' => $invoice->invoice_date->toDateString(), 'isCancelled' => $invoice->status === 'cancelled',
        ]);
    }

    /** Devis d'un brouillon, ou bon de livraison d'une vente : ni l'un ni l'autre n'est numerote ni enregistre. */
    public function ofSale(Sale $sale, string $kind, string $language): string
    {
        return $this->render($kind, $language, $this->content->ofSale($sale), [
            'number' => $sale->code, 'date' => $sale->sale_date->toDateString(), 'isCancelled' => $sale->status === 'cancelled',
        ]);
    }

    /**
     * @param  array<string, mixed>  $content
     * @param  array{number: string, date: string, isCancelled: bool}  $piece
     */
    private function render(string $kind, string $language, array $content, array $piece): string
    {
        return PdfDocument::render('pdf.invoice', [
            'kind' => $kind, 'content' => $content, ...$piece,
            'logo' => $this->logo($content['logo'] ?? null),
            'label' => fn (string $key, array $values = []) => __("invoice.{$key}", $values, $language),
            'inWords' => $language === 'fr' && in_array($kind, ['invoice', 'credit_note'], true) ? self::inWords($content['total']) : null,
        ], $language, $piece['number']);
    }

    private static function inWords(string $total): string
    {
        [$whole, $cents] = explode('.', (string) BigDecimal::of($total)->toScale(2, RoundingMode::HalfEven));
        $words = FrenchNumber::inWords((int) $whole);
        // « un million de dinars », mais « un million cent dinars »
        $of = preg_match('/(million|milliard)s?$/', $words) ? 'de ' : '';
        $unit = $of . ((int) $whole > 1 ? 'dinars algériens' : 'dinar algérien');

        return "{$words} {$unit}" . ((int) $cents ? ' et ' . FrenchNumber::inWords((int) $cents) . ((int) $cents > 1 ? ' centimes' : ' centime') : '');
    }

    private function logo(?string $path): ?string
    {
        $image = $path ? Storage::disk('private')->get($path) : null;

        return $image ? 'data:image/png;base64,' . base64_encode($image) : null;
    }
}
