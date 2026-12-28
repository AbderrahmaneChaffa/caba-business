<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Api\PaymentController as WorkspacePayments;
use App\Http\Controllers\Controller;
use App\Models\PaymentProof;
use App\Services\SubscriptionService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Virements des commercants : verifier un justificatif, l'accepter ou le refuser, suivre les encaissements. */
class PaymentController extends Controller
{
    private const MONTHS = 12;

    public function __construct(private readonly SubscriptionService $subscriptions)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:in_review,awaiting_proof,approved,rejected,cancelled'],
        ]);
        $status = $data['status'] ?? null;
        $query = $this->payments()->with(['plan', 'fromPlan', 'workspace.owner', 'reviewedBy'])
            ->when($status, fn ($query) => match ($status) {
                'in_review' => $query->where('status', 'pending')->whereNotNull('file_path')->oldest('updated_at'),
                'awaiting_proof' => $query->where('status', 'pending')->whereNull('file_path'),
                default => $query->where('status', $status),
            });
        if (isset($data['search'])) {
            $pattern = '%' . addcslashes($data['search'], '%_\\') . '%';
            $query->where(fn ($query) => $query->where('number', 'ilike', $pattern)->orWhere('reference', 'ilike', $pattern)
                ->orWhereHas('workspace', fn ($workspace) => $workspace->where('name', 'ilike', $pattern)));
        }
        $page = $query->latest()->orderBy('id')->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map(self::format(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    /** Montants recus par mois de validation, les mois vides compris. */
    public function revenue(): JsonResponse
    {
        $first = CarbonImmutable::now()->startOfMonth()->subMonths(self::MONTHS - 1);
        $received = $this->payments()->where('status', 'approved');
        $months = $received->clone()->where('reviewed_at', '>=', $first)
            ->selectRaw("to_char(reviewed_at, 'YYYY-MM') as month, sum(received_amount)::numeric(18, 2) as total, count(*) as payments")
            ->groupBy('month')->toBase()->get()->keyBy('month');

        return response()->json(['data' => [
            'months' => collect(range(0, self::MONTHS - 1))->map(fn (int $index) => $first->addMonths($index)->format('Y-m'))
                ->map(fn (string $month) => ['month' => $month, 'total' => $months[$month]->total ?? '0.00', 'payments' => (int) ($months[$month]->payments ?? 0)]),
            'by_plan' => $received->clone()->where('reviewed_at', '>=', $first)->join('plans', 'plans.id', '=', 'payment_proofs.plan_id')
                ->groupBy('plans.name', 'plans.sort_order')->orderBy('plans.sort_order')->toBase()
                ->get(['plans.name', DB::raw('sum(received_amount)::numeric(18, 2) as total'), DB::raw('count(*) as payments')]),
            'total' => $received->clone()->toBase()->selectRaw('coalesce(sum(received_amount), 0)::numeric(18, 2) as total')->value('total'),
            'waiting' => $this->payments()->where('status', 'pending')->whereNotNull('file_path')->count(),
        ]]);
    }

    public function proof(string $payment): StreamedResponse
    {
        return WorkspacePayments::file($this->payments()->findOrFail($payment));
    }

    public function approve(Request $request, string $payment): JsonResponse
    {
        $data = $request->validate([
            'received_amount' => ['required', 'decimal:0,2', 'min:0', 'max:99999999'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);
        $payment = $this->subscriptions->approve($this->payments()->findOrFail($payment), $request->user(), $data['received_amount'], $data['note'] ?? null);

        return response()->json(['data' => self::format($payment->load(['plan', 'fromPlan', 'workspace.owner', 'reviewedBy']))]);
    }

    public function reject(Request $request, string $payment): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $payment = $this->subscriptions->reject($this->payments()->findOrFail($payment), $request->user(), $data['reason']);

        return response()->json(['data' => self::format($payment->load(['plan', 'fromPlan', 'workspace.owner', 'reviewedBy']))]);
    }

    /** L'administration voit les paiements de tous les espaces, et d'eux rien d'autre. */
    private function payments(): Builder
    {
        return PaymentProof::withoutGlobalScope('workspace');
    }

    /** @return array<string, mixed> */
    private static function format(PaymentProof $payment): array
    {
        return [
            ...$payment->summary(),
            'received_amount' => $payment->received_amount,
            'reviewed_by' => $payment->reviewedBy?->name,
            'workspace' => ['id' => $payment->workspace->id, 'name' => $payment->workspace->name, 'owner' => $payment->workspace->owner?->name],
        ];
    }
}
