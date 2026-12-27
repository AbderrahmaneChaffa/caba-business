<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InvoiceResource;
use App\Models\Invoice;
use App\Models\Sale;
use App\Models\Workspace;
use App\Services\InvoicePdf;
use App\Services\InvoiceService;
use App\Support\InvoiceSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class InvoiceController extends Controller
{
    public function __construct(private readonly InvoiceService $invoices, private readonly InvoicePdf $pdf)
    {
    }

    /** Liste, avec le total facture : factures en vigueur moins avoirs. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'kind' => ['nullable', 'in:invoice,credit_note'],
            'status' => ['nullable', 'in:issued,cancelled'],
            'customer_id' => ['nullable', 'uuid'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);
        $invoices = Invoice::query()
            ->when($filters['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['number', "content->customer->name"]))
            ->when($filters['kind'] ?? null, fn ($query, $kind) => $query->where('kind', $kind))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['customer_id'] ?? null, fn ($query, $id) => $query->whereIn('sale_id', Sale::where('customer_id', $id)->select('id')))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('invoice_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('invoice_date', '<=', $date));
        $totals = (clone $invoices)->valid()->toBase()
            ->selectRaw("count(*) as count, coalesce(sum(case kind when 'invoice' then total_amount else -total_amount end), 0) as total")->first();

        return InvoiceResource::collection(
            $invoices->with(['sale.customer', 'original'])->orderByDesc('invoice_date')->orderByDesc('issued_at')->orderBy('id')->paginate($this->perPage($request))
        )->additional(['totals' => ['count' => $totals->count, 'total_amount' => $totals->total]]);
    }

    /** Facture d'une vente, ou avoir d'un retour. */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'sale_id' => ['required_without:sale_return_id', 'prohibits:sale_return_id', 'uuid'],
            'sale_return_id' => ['required_without:sale_id', 'uuid'],
            'invoice_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'language' => ['nullable', Rule::in(Invoice::LANGUAGES)],
        ]);
        $options = array_filter(['invoice_date' => $data['invoice_date'] ?? null, 'language' => $data['language'] ?? null]);
        $invoice = isset($data['sale_id'])
            ? $this->invoices->issue($data['sale_id'], $options, $request->user())
            : $this->invoices->issueCreditNote($data['sale_return_id'], $options, $request->user());

        return $this->resource($invoice)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $invoice): InvoiceResource
    {
        return $this->resource(Invoice::findOrFail($invoice));
    }

    public function pdf(Workspace $workspace, string $invoice): Response
    {
        $invoice = Invoice::findOrFail($invoice);

        return $this->file($this->pdf->ofInvoice($invoice), $invoice->number);
    }

    /** Devis d'un brouillon, ou bon de livraison d'une vente. */
    public function document(Request $request, Workspace $workspace, string $sale, string $kind): Response
    {
        $data = $request->validate(['language' => ['nullable', Rule::in(Invoice::LANGUAGES)]]);
        $sale = Sale::findOrFail($sale);

        if ($kind === 'delivery_note') {
            $sale->ensureConfirmed();
        } else {
            $sale->ensureEditable();
        }

        return $this->file($this->pdf->ofSale($sale, $kind, $data['language'] ?? InvoiceSettings::get()['language']), $sale->code);
    }

    public function cancel(Request $request, Workspace $workspace, string $invoice): InvoiceResource
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return $this->resource($this->invoices->cancel($invoice, $data['reason'], $request->user()));
    }

    public function send(Request $request, Workspace $workspace, string $invoice): InvoiceResource
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:255']]);

        return $this->resource($this->invoices->send(Invoice::findOrFail($invoice), $data['email']));
    }

    private function resource(Invoice $invoice): InvoiceResource
    {
        return new InvoiceResource($invoice->refresh()->load(['sale.customer', 'original', 'createdBy', 'cancelledBy']));
    }

    private function file(string $pdf, string $name): Response
    {
        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . preg_replace('/[^\w.-]+/', '_', $name) . '.pdf"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
