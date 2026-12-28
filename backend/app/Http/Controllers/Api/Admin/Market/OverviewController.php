<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Http\Controllers\Controller;
use App\Models\Listing;
use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Models\Store;
use App\Support\WeeklyCount;
use Illuminate\Http\JsonResponse;

/** Etat global de Caba Market : des nombres et des totaux, jamais le detail d'une boutique ou d'un acheteur. */
class OverviewController extends Controller
{
    private const DAYS = 30;

    private const TOP = 5;

    public function __invoke(): JsonResponse
    {
        $orders = fn () => MarketOrder::withoutGlobalScope('workspace')->toBase();
        $recent = fn () => $orders()->where('created_at', '>', now()->subDays(self::DAYS));
        $listings = Listing::withoutGlobalScope('workspace')->toBase()->selectRaw("count(*) filter (where status = 'pending') pending, count(*) filter (where status = 'removed') removed")
            ->selectRaw('count(*) filter (where is_live and exists (select 1 from stores where stores.id = store_id and stores.is_open)) live')->first();
        $stores = Store::withoutGlobalScope('workspace')->toBase()->selectRaw("count(*) filter (where status = 'pending') pending, count(*) filter (where status = 'suspended') suspended, count(*) filter (where is_open) open")->first();
        $cases = MarketCase::withoutGlobalScope('workspace')->toBase()->where('status', 'open')->selectRaw("count(*) filter (where kind = 'report') reports, count(*) filter (where kind = 'claim') claims")->first();
        $weeks = WeeklyCount::of($orders());

        return response()->json(['data' => [
            'waiting' => ['stores' => (int) $stores->pending, 'listings' => (int) $listings->pending, 'reports' => (int) $cases->reports, 'claims' => (int) $cases->claims],
            'stores' => ['open' => (int) $stores->open, 'suspended' => (int) $stores->suspended],
            'listings' => ['live' => (int) $listings->live, 'removed' => (int) $listings->removed],
            'orders' => [
                'days' => self::DAYS,
                'placed' => $recent()->count(),
                // Refusees, annulees ou sans reponse : ce que les acheteurs n'ont pas recu
                'lost' => $recent()->whereIn('status', ['refused', 'cancelled'])->count(),
                'delivered' => $recent()->whereIn('status', ['delivered', 'refunded'])->count(),
                'amount' => $recent()->whereNotIn('status', ['refused', 'cancelled'])->selectRaw('coalesce(sum(total), 0)::numeric(18, 2) as total')->value('total'),
                'wilayas' => $recent()->whereNotNull('wilaya')->groupBy('wilaya')->selectRaw('wilaya, count(*) as count')->orderByDesc('count')->orderBy('wilaya')->limit(self::TOP)->get(),
            ],
            'weeks' => array_map(fn (string $week, int $count) => ['week' => $week, 'count' => $count], array_keys($weeks), $weeks),
        ]]);
    }
}
