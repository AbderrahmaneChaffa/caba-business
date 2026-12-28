<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Http\Controllers\Api\Admin\LogController;
use App\Http\Controllers\Controller;
use App\Market\ListingPrice;
use App\Market\ListingService;
use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\MarketCase;
use App\Models\PlatformLog;
use App\Models\ProductImage;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Annonces proposees au public. Ni brouillon, ni fiche interne, ni cout, ni stock, ni nombre de ventes. */
class ListingController extends Controller
{
    private const EVENTS = ['approve' => 'listing_approved', 'reject' => 'listing_rejected', 'remove' => 'listing_removed', 'restore' => 'listing_restored'];

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:pending,published,paused,rejected,removed'],
            'category_id' => ['nullable', 'uuid'],
            'store_id' => ['nullable', 'uuid'],
            'reported' => ['nullable', 'boolean'],
        ]);
        $query = $this->listings()
            ->when($data['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['title']))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['category_id'] ?? null, fn ($query, $category) => $query->where('market_category_id', $category))
            ->when($data['store_id'] ?? null, fn ($query, $store) => $query->where('store_id', $store))
            ->when($request->boolean('reported'), fn ($query) => $query->whereHas('cases', $this->openReports(...)))
            ->orderByRaw("status = 'pending' desc")->orderByDesc('updated_at')->orderBy('id');

        return $this->paged($query->paginate($this->perPage($request)), self::row(...));
    }

    public function show(string $listing): JsonResponse
    {
        $listing = $this->listings()->findOrFail($listing);

        return response()->json(['data' => [
            ...self::row($listing),
            ...$listing->only(['description', 'details', 'status_reason', 'published_at', 'unit_names', 'unit_quantity']),
            'images' => $listing->images->map(fn (ProductImage $image) => $image->card()),
            'variants' => $listing->variants->where('is_active', true)->values()->map(fn (ListingVariant $variant) => [...$variant->only(['id', 'name']), ...ListingPrice::of($listing, $variant)]),
            'cases' => MarketCase::everywhere()->where('listing_id', $listing->id)->latest()->orderBy('id')->limit(20)->get()->map(CaseController::row(...)),
            'logs' => PlatformLog::with('user')->where('target_type', 'Listing')->where('target_id', $listing->id)->latest('created_at')->limit(20)->get()->map(LogController::format(...)),
        ]]);
    }

    public function updateStatus(Request $request, ListingService $listings, string $listing): JsonResponse
    {
        $data = $request->validate(['action' => ['required', 'in:' . implode(',', array_keys(self::EVENTS))], 'reason' => ['nullable', 'required_unless:action,approve', 'string', 'max:500']]);
        $found = $this->listings()->findOrFail($listing);

        // Le service recalcule la quantite en ligne : il travaille dans l'espace de l'annonce
        CurrentWorkspace::within(Workspace::withTrashed()->findOrFail($found->workspace_id), fn () => DB::transaction(function () use ($listings, $found, $data) {
            $decided = $listings->decide($found, $data['action'], $data['reason'] ?? null);
            PlatformLog::record(PlatformLog::ADMIN, self::EVENTS[$data['action']], $decided, reason: $data['reason'] ?? null);
        }));

        return $this->show($listing);
    }

    /** @return Builder<Listing> */
    private function listings(): Builder
    {
        $anywhere = fn ($query) => $query->withoutGlobalScope('workspace');

        return Listing::withoutGlobalScope('workspace')->where('status', '<>', 'draft')->with(['store' => $anywhere, 'images' => $anywhere, 'variants' => $anywhere, 'category'])
            ->withCount(['cases as open_reports_count' => $this->openReports(...)]);
    }

    private function openReports(Builder $cases): void
    {
        $cases->withoutGlobalScope('workspace')->where('status', 'open');
    }

    /** @return array<string, mixed> */
    private static function row(Listing $listing): array
    {
        return [
            ...$listing->only(['id', 'slug', 'title', 'status', 'updated_at']),
            // Visible des acheteurs en ce moment
            'is_visible' => $listing->is_live && $listing->store->is_open,
            ...ListingPrice::of($listing),
            'image' => $listing->images->first()?->card(),
            'store' => $listing->store->only(['id', 'name']),
            'category' => $listing->category?->only(['id', 'name', 'icon']),
            'open_reports_count' => $listing->open_reports_count,
        ];
    }
}
