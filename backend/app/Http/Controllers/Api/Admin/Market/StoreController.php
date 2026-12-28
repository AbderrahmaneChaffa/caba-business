<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Http\Controllers\Api\Admin\LogController;
use App\Http\Controllers\Controller;
use App\Market\PublicImages;
use App\Market\StoreService;
use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Models\PlatformLog;
use App\Models\Store;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Boutiques de Caba Market. L'administration lit ce que la boutique montre aux acheteurs, et des nombres ; un
 * brouillon jamais envoye ne la regarde pas.
 */
class StoreController extends Controller
{
    /** Periode sur laquelle se juge la facon dont une boutique traite ses commandes. */
    private const DAYS = 90;

    private const EVENTS = ['approve' => 'store_approved', 'send_back' => 'store_sent_back', 'suspend' => 'store_suspended', 'restore' => 'store_restored'];

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:pending,active,closed,suspended,draft'],
        ]);
        $query = $this->stores()
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['search'] ?? null, function (Builder $query, string $text) {
                $pattern = '%' . addcslashes($text, '%_\\') . '%';
                $query->where(fn ($query) => $query->where('name', 'ilike', $pattern)->orWhere('slug', 'ilike', $pattern)
                    ->orWhereHas('workspace', fn ($workspace) => $workspace->where('name', 'ilike', $pattern)));
            })
            // Celles qui attendent une reponse d'abord, la plus ancienne en tete
            ->orderByRaw("status = 'pending' desc")->orderByRaw("case when status = 'pending' then submitted_at end")->orderByDesc('opened_at')->orderBy('id');

        return $this->paged($query->paginate($this->perPage($request)), self::row(...));
    }

    public function show(StoreService $stores, string $store): JsonResponse
    {
        $store = $this->stores()->findOrFail($store);
        /** @var Workspace $workspace */
        $workspace = $store->workspace;
        $perStatus = fn ($query) => $query->withoutGlobalScope('workspace')->where('store_id', $store->id)->toBase()->groupBy('status')->selectRaw('status, count(*) as count')->pluck('count', 'status');

        return response()->json(['data' => [
            ...self::row($store),
            ...$store->only([
                'status_reason', 'opened_at', 'headline', 'description', 'phone', 'whatsapp', 'email', 'wilaya', 'commune', 'address',
                'legal_name', 'registry_number', 'tax_number', 'delivery_enabled', 'pickup_enabled',
            ]),
            'banner' => PublicImages::urls($store->banner),
            // Ouverte, mais invisible : essai termine, abonnement impaye, espace suspendu ou offre sans boutique
            'is_blocked' => $store->status === 'active' && !$store->is_open,
            'missing' => CurrentWorkspace::within($workspace, fn () => $stores->missing($store)),
            'listings' => $perStatus($store->listings()->where('status', '<>', 'draft')),
            'orders' => ['days' => self::DAYS, 'by_status' => $perStatus(MarketOrder::query()->where('created_at', '>', now()->subDays(self::DAYS)))],
            'cases' => MarketCase::everywhere()->where('store_id', $store->id)->latest()->orderBy('id')->limit(10)->get()->map(CaseController::row(...)),
            'logs' => PlatformLog::with('user')->where('target_type', 'Store')->where('target_id', $store->id)->latest('created_at')->limit(20)->get()->map(LogController::format(...)),
        ]]);
    }

    public function updateStatus(Request $request, StoreService $stores, string $store): JsonResponse
    {
        $data = $request->validate(['action' => ['required', 'in:' . implode(',', array_keys(self::EVENTS))], 'reason' => ['nullable', 'required_unless:action,approve', 'string', 'max:500']]);

        DB::transaction(function () use ($stores, $store, $data) {
            $decided = $stores->decide($store, $data['action'], $data['reason'] ?? null);
            PlatformLog::record(PlatformLog::ADMIN, self::EVENTS[$data['action']], $decided, reason: $data['reason'] ?? null);
        });

        return $this->show($stores, $store);
    }

    /** @return Builder<Store> envoyees au moins une fois a l'administration, ou ouvertes sans son accord */
    private function stores(): Builder
    {
        return Store::withoutGlobalScope('workspace')->where(fn ($query) => $query->where('status', '<>', 'draft')->orWhereNotNull('submitted_at'))
            ->with(['workspace' => fn ($query) => $query->withTrashed()])
            ->withCount([
                'listings as live_count' => fn ($listings) => $listings->withoutGlobalScope('workspace')->where('is_live', true),
                'cases as open_cases_count' => fn ($cases) => $cases->withoutGlobalScope('workspace')->where('status', 'open'),
            ]);
    }

    /** @return array<string, mixed> */
    private static function row(Store $store): array
    {
        return [
            ...$store->only(['id', 'slug', 'name', 'status', 'is_open', 'submitted_at']),
            'logo' => PublicImages::urls($store->logo),
            'workspace' => $store->workspace?->only(['id', 'name']),
            'live_count' => $store->live_count,
            'open_cases_count' => $store->open_cases_count,
        ];
    }
}
