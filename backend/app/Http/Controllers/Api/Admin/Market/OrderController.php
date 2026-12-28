<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Http\Controllers\Controller;
use App\Market\Wilayas;
use App\Models\MarketOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Commandes de toute la plateforme, sans leur acheteur ni leurs articles. Le detail reste a la boutique. */
class OrderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:20'], // numero : ni nom, ni telephone
            'status' => ['nullable', Rule::in(array_keys(MarketOrder::NEXT))],
            'store_id' => ['nullable', 'uuid'],
            'wilaya' => ['nullable', ...Wilayas::RULE],
        ]);
        $anywhere = fn ($query) => $query->withoutGlobalScope('workspace');
        $query = MarketOrder::withoutGlobalScope('workspace')->with(['store' => $anywhere, 'claims' => $anywhere])
            ->when($data['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['number']))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['store_id'] ?? null, fn ($query, $store) => $query->where('store_id', $store))
            ->when($data['wilaya'] ?? null, fn ($query, $wilaya) => $query->where('wilaya', $wilaya))
            ->orderByDesc('created_at')->orderBy('id');

        return $this->paged($query->paginate($this->perPage($request)), fn (MarketOrder $order) => [
            ...$order->only(['id', 'number', 'status', 'fulfilment', 'wilaya', 'total', 'created_at']),
            'store' => $order->store->only(['id', 'name']),
            'open_claim_id' => $order->claims->firstWhere('status', 'open')?->id,
        ]);
    }
}
