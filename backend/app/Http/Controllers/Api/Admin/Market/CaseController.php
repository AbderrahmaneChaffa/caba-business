<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Http\Controllers\Controller;
use App\Market\CaseService;
use App\Market\OrderAccess;
use App\Market\PublicOrder;
use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Models\MarketOrderEvent;
use App\Models\MarketOrderItem;
use App\Models\PlatformLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Signalements et reclamations. C'est le seul endroit ou l'administration lit les coordonnees d'un acheteur :
 * celles d'une commande sur laquelle il a lui-meme demande de l'aide.
 */
class CaseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['nullable', 'in:report,claim'],
            'status' => ['nullable', 'in:' . implode(',', MarketCase::STATUSES)],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $query = MarketCase::everywhere()
            ->when($data['kind'] ?? null, fn ($query, $kind) => $query->where('kind', $kind))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['search'] ?? null, fn ($query, $text) => $query->where(fn ($query) => $query
                ->where('subject', 'ilike', $pattern = '%' . addcslashes($text, '%_\\') . '%')->orWhereHas('store', fn ($store) => $store->where('name', 'ilike', $pattern))))
            // Ouvertes d'abord, la plus ancienne en tete ; puis les dernieres fermees
            ->orderByRaw("status = 'open' desc")->orderByRaw("case when status = 'open' then created_at end")->orderByDesc('closed_at')->orderBy('id');

        return $this->paged($query->paginate($this->perPage($request)), self::row(...));
    }

    public function show(string $case): JsonResponse
    {
        $case = MarketCase::everywhere()->with(['messages', 'listing', 'order'])->findOrFail($case);

        return response()->json(['data' => [
            ...self::row($case),
            ...$case->thread(),
            'message' => $case->message,
            'store' => $case->store->only(['id', 'name', 'phone']),
            'listing' => $case->listing?->only(['id', 'title', 'status']),
            'order' => $case->order ? $this->order($case->order) : null,
        ]]);
    }

    /** Message lu par l'acheteur et la boutique. */
    public function reply(Request $request, CaseService $cases, string $case): JsonResponse
    {
        $data = $request->validate(['message' => ['required', 'string', 'max:1000']]);
        $found = MarketCase::everywhere()->where('kind', 'claim')->findOrFail($case);
        DB::transaction(function () use ($cases, $found, $data, $request) {
            $cases->reply($found, 'platform', $data['message'], $request->user());
            PlatformLog::record(PlatformLog::ADMIN, 'market_case_answered', $found);
        });

        return $this->show($case);
    }

    public function close(Request $request, CaseService $cases, string $case): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:resolved,dismissed'], 'reason' => ['required', 'string', 'max:500']]);
        $found = MarketCase::everywhere()->findOrFail($case);
        DB::transaction(function () use ($cases, $found, $data, $request) {
            $cases->decide($found, $data['status'], $data['reason'], $request->user());
            PlatformLog::record(PlatformLog::ADMIN, "market_case_{$data['status']}", $found, reason: $data['reason']);
        });

        return $this->show($case);
    }

    /** @return array<string, mixed> */
    public static function row(MarketCase $case): array
    {
        return [
            ...$case->only(['id', 'kind', 'subject', 'reason', 'status', 'created_at', 'closed_at']),
            'store' => $case->store->only(['id', 'name']),
            // Reclamation a laquelle la boutique a deja repondu
            'is_answered' => $case->is_answered,
        ];
    }

    /** @return array<string, mixed> */
    private function order(MarketOrder $order): array
    {
        return OrderAccess::inside($order, fn () => [
            ...PublicOrder::summary($order->load(['items', 'events', 'sale'])),
            ...$order->only(['contact_name', 'contact_phone', 'contact_email', 'wilaya', 'payment_method', 'carrier', 'tracking_number', 'status_reason']),
            'items' => $order->items->map(fn (MarketOrderItem $item) => ['title' => $item->title, 'variant' => $item->variant_name, 'quantity' => $item->quantity, 'line_total' => $item->line_total]),
            'events' => $order->events->map(fn (MarketOrderEvent $event) => ['status' => $event->to_status, 'actor' => $event->actor, 'at' => $event->created_at]),
        ]);
    }
}
