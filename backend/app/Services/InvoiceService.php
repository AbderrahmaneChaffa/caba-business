<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Invoice;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\InvoiceSent;
use App\Support\CurrentWorkspace;
use App\Support\InvoiceSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * Factures et avoirs. Les numeros se suivent sans trou ni doublon : l'espace reste verrouille du calcul du
 * numero a l'enregistrement, et un echec rend le numero.
 */
class InvoiceService
{
    /** Le serveur d'envoi est commun a toutes les entreprises : aucune ne doit pouvoir l'epuiser. */
    private const EMAILS_PER_DAY = 50;

    public function __construct(private readonly InvoiceContent $content)
    {
    }

    /** @param  array{invoice_date?: ?string, language?: ?string}  $data */
    public function issue(string $sale, array $data, User $user): Invoice
    {
        return DB::transaction(function () use ($sale, $data, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($sale);
            $sale->ensureConfirmed();

            if ($sale->invoice()->exists()) {
                throw new ApiException(409, 'ALREADY_INVOICED', 'This sale already has an invoice.');
            }

            return $this->create('invoice', $sale, $sale->sale_date->toDateString(), $data, $user, [
                'total_amount' => $sale->total_amount, 'content' => $this->content->ofSale($sale),
            ]);
        }, 3);
    }

    /** Avoir d'un retour : il corrige la facture en vigueur de la vente. */
    public function issueCreditNote(string $return, array $data, User $user): Invoice
    {
        return DB::transaction(function () use ($return, $data, $user) {
            $sale = Sale::lockForUpdate()->findOrFail(SaleReturn::findOrFail($return)->sale_id);
            $return = SaleReturn::findOrFail($return);
            $original = $sale->invoice()->first() ?? throw new ApiException(409, 'NOT_INVOICED', 'This sale has no invoice to correct.');

            if ($return->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This return is cancelled.');
            }
            if (Invoice::valid()->where('sale_return_id', $return->id)->exists()) {
                throw new ApiException(409, 'ALREADY_INVOICED', 'This return already has a credit note.');
            }
            $earliest = max($return->return_date->toDateString(), $original->invoice_date->toDateString());

            return $this->create('credit_note', $sale, $earliest, ['language' => $original->language, ...$data], $user, [
                'sale_return_id' => $return->id, 'invoice_id' => $original->id,
                'total_amount' => $return->amount, 'content' => $this->content->ofReturn($return, $original),
            ]);
        }, 3);
    }

    /** Le numero reste pris et la facture reste consultable, barree. */
    public function cancel(string $id, string $reason, User $user): Invoice
    {
        return DB::transaction(function () use ($id, $reason, $user) {
            Sale::lockForUpdate()->findOrFail(Invoice::findOrFail($id)->sale_id);
            $invoice = Invoice::findOrFail($id);

            if ($invoice->status === 'cancelled') {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This invoice is already cancelled.');
            }
            if ($invoice->creditNotes()->valid()->exists()) {
                throw new ApiException(409, 'HAS_CREDIT_NOTES', 'Cancel the credit notes of this invoice first.');
            }
            $invoice->update(['status' => 'cancelled', 'cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);

            return $invoice;
        }, 3);
    }

    public function send(Invoice $invoice, string $email): Invoice
    {
        if ($invoice->status !== 'issued') {
            throw new ApiException(409, 'ALREADY_CANCELLED', 'A cancelled invoice cannot be sent.');
        }
        $key = 'invoice-emails:' . CurrentWorkspace::id();

        if (RateLimiter::tooManyAttempts($key, self::EMAILS_PER_DAY)) {
            throw new ApiException(429, 'EMAIL_LIMIT_REACHED', 'Too many invoices sent today.', ['limit' => self::EMAILS_PER_DAY]);
        }
        RateLimiter::hit($key, 86400);
        Notification::route('mail', $email)->notify((new InvoiceSent($invoice))->locale($invoice->language));
        $invoice->update(['sent_at' => now(), 'sent_to' => $email]);

        return $invoice;
    }

    /**
     * @param  array{invoice_date?: ?string, language?: ?string}  $data
     * @param  array<string, mixed>  $values
     */
    private function create(string $kind, Sale $sale, string $earliest, array $data, User $user, array $values): Invoice
    {
        // Toujours le dernier verrou pris, comme CodeGenerator
        Workspace::whereKey(CurrentWorkspace::id())->lock('for no key update')->first();
        $settings = InvoiceSettings::get();
        $date = $data['invoice_date'] ?? max($earliest, now(app('current_workspace')->timezone)->toDateString());
        $series = $settings["{$kind}_prefix"] . '-' . substr($date, 0, 4);
        $last = Invoice::where('series', $series)->orderByDesc('sequence')->first(['sequence', 'invoice_date']);
        $minimum = max($earliest, $last?->invoice_date->toDateString() ?? $earliest);

        // Une piece plus recente ne porte jamais un numero plus petit
        if ($date < $minimum) {
            throw ValidationException::withMessages(['invoice_date' => __('validation.invoice_date_too_early', ['date' => date('d/m/Y', strtotime($minimum))])]);
        }
        $first = $kind === 'invoice' && (int) $settings['first_number_year'] === (int) substr($date, 0, 4) ? (int) $settings['first_number'] : 1;
        $sequence = $last ? $last->sequence + 1 : $first;

        return Invoice::create([
            'kind' => $kind, 'sale_id' => $sale->id, 'status' => 'issued',
            'number' => sprintf('%s-%04d', $series, $sequence), 'series' => $series, 'sequence' => $sequence,
            'invoice_date' => $date, 'issued_at' => now(), 'created_by' => $user->id,
            'language' => $data['language'] ?? $settings['language'],
            ...$values,
        ]);
    }
}
