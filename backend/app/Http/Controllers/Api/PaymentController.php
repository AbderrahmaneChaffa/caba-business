<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PaymentProof;
use App\Models\Workspace;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Paiements de l'abonnement et leurs justificatifs. Le montant est toujours calcule par le serveur. */
class PaymentController extends Controller
{
    public function __construct(private readonly SubscriptionService $subscriptions)
    {
    }

    public function index(Request $request, Workspace $workspace): JsonResponse
    {
        $page = PaymentProof::with(['plan', 'fromPlan'])->latest()->orderBy('id')->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map(fn (PaymentProof $payment) => $payment->summary()),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    /** Renouvellement : l'offre en cours, ou celle deja choisie pour la suite. */
    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate(['billing_cycle' => ['sometimes', 'in:monthly,yearly']]);
        $payment = $this->subscriptions->requestPayment($workspace, $request->user(), null, $data['billing_cycle'] ?? null);

        return response()->json(['data' => $payment->load(['plan', 'fromPlan'])->summary()], 201);
    }

    public function storeProof(Request $request, Workspace $workspace, string $payment): JsonResponse
    {
        $payment = PaymentProof::findOrFail($payment);
        $data = $request->validate([
            // Le contenu est examine, pas seulement l'extension annoncee
            'file' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,webp,pdf'],
            'reference' => ['nullable', 'string', 'max:100'],
            'paid_on' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
        ]);
        $payment = $this->subscriptions->attachProof($payment, $request->user(), $data['file'], $data);

        return response()->json(['data' => $payment->load(['plan', 'fromPlan'])->summary()], 201);
    }

    public function proof(Workspace $workspace, string $payment): StreamedResponse
    {
        return self::file(PaymentProof::findOrFail($payment));
    }

    public function destroy(Workspace $workspace, string $payment): Response
    {
        $this->subscriptions->cancelPayment(PaymentProof::findOrFail($payment));

        return response()->noContent();
    }

    public static function file(PaymentProof $payment): StreamedResponse
    {
        abort_unless($payment->file_path !== null, 404);

        return Storage::disk(SubscriptionService::DISK)->response($payment->file_path, $payment->file_name, [
            'Content-Type' => $payment->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
