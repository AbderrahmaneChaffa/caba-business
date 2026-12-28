<?php

namespace App\Http\Controllers\Api\Market;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Market\OrderAccess;
use App\Market\PublicOrder;
use App\Models\MarketOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

/** Commandes d'un acheteur connecte. Chacune donne la cle de son suivi : le detail et l'annulation passent par la. */
class AccountController extends Controller
{
    private const GROUPS = [
        'open' => ['pending', ...MarketOrder::OPEN],
        'done' => ['delivered', 'refunded', 'refused', 'cancelled'],
    ];

    public function orders(Request $request): JsonResponse
    {
        $data = $request->validate([
            'group' => ['nullable', Rule::in(array_keys(self::GROUPS))],
            'per_page' => ['nullable', 'integer', 'between:1,30'],
        ]);
        $page = MarketOrder::where('user_id', $request->user()->id)
            ->when($data['group'] ?? null, fn ($query, $group) => $query->whereIn('status', self::GROUPS[$group]))
            ->orderByDesc('created_at')->orderBy('id')->paginate($data['per_page'] ?? 10);

        return response()->json([
            'data' => PublicOrder::cards($page->getCollection()),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    /** Rattache au compte une commande passee sans lui. La cle de son lien prouve qu'elle est a cette personne. */
    public function keep(Request $request, OrderAccess $access, string $number): JsonResponse
    {
        $order = $access->byKey($number, (string) $request->header(OrderController::KEY));
        $user = $request->user()->id;

        return response()->json(['data' => OrderAccess::inside($order, function () use ($order, $user) {
            MarketOrder::whereKey($order->id)->whereNull('user_id')->update(['user_id' => $user]);
            if ($order->refresh()->user_id !== $user) {
                throw new ApiException(409, 'ORDER_OWNED', 'This order already belongs to another account.');
            }

            return PublicOrder::page($order);
        })]);
    }
}
