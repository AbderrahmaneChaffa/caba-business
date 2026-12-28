<?php

namespace App\Http\Controllers\Api\Market;

use App\Http\Controllers\Api\ListingController;
use App\Http\Controllers\Controller;
use App\Market\PublicImages;
use App\Market\Wilayas;
use App\Models\Store;
use App\Models\StoreDeliveryRate;
use App\Models\SystemSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/**
 * Pages publiques de Caba Market. Chaque reponse nomme les colonnes qui sortent : ce qui n'est pas ecrit ici
 * n'est jamais public.
 */
class MarketController extends Controller
{
    /** Lu avant tout, y compris quand le marche est ferme. */
    public function show(): JsonResponse
    {
        return response()->json(['data' => [
            'is_open' => SystemSetting::current()['market_open'],
            'wilayas' => Wilayas::all(),
            'categories' => ListingController::categories(),
        ]]);
    }

    public function stores(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:80'], 'wilaya' => ['nullable', ...Wilayas::RULE]]);
        $page = Store::open()
            ->when($data['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['name', 'headline']))
            ->when($data['wilaya'] ?? null, fn ($query, $wilaya) => $query->where('wilaya', $wilaya))
            ->orderBy('name')->orderBy('id')->paginate(min(48, $this->perPage($request)));

        return response()->json([
            'data' => $page->map(self::card(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    public function store(string $slug): JsonResponse
    {
        $store = Store::open()->with('deliveryRates')->where('slug', $slug)->firstOrFail();

        return response()->json(['data' => [
            ...self::card($store),
            ...$store->only(['description', 'phone', 'whatsapp', 'email', 'commune', 'address', 'legal_name', 'registry_number', 'tax_number']),
            ...$store->only(['delivery_enabled', 'delivery_note', 'free_delivery_from', 'pickup_enabled', 'pickup_note']),
            'rates' => $store->deliveryRates->map(fn (StoreDeliveryRate $rate) => $rate->only(['wilaya', 'fee', 'days_min', 'days_max'])),
        ]]);
    }

    /** @return array<string, mixed> */
    public static function card(Store $store): array
    {
        return [
            ...$store->only(['slug', 'name', 'headline', 'wilaya']),
            'logo' => PublicImages::urls($store->logo),
            'banner' => PublicImages::urls($store->banner),
        ];
    }
}
