<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\MarketOrderResource;
use App\Market\CaseService;
use App\Market\OrderService;
use App\Market\Phone;
use App\Models\MarketOrder;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\StockLedger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/** Commandes de Caba Market recues par la boutique de l'espace. */
class MarketOrderController extends Controller
{
    /** Onglets de la liste par etat. Deux autres croisent les etats : l'argent a encaisser, les reclamations. */
    private const GROUPS = [
        'pending' => ['pending'],
        'open' => MarketOrder::OPEN,
        'done' => ['delivered', 'refunded', 'refused', 'cancelled'],
    ];

    public function __construct(private readonly OrderService $orders)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'group' => ['nullable', Rule::in([...array_keys(self::GROUPS), 'to_collect', 'claims'])],
            'status' => ['nullable', Rule::in(array_keys(MarketOrder::NEXT))],
            'search' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $timezone = app('current_workspace')->timezone;
        $isOpen = fn ($claims) => $claims->where('status', 'open');
        $orders = MarketOrder::query()
            ->when($filters['group'] ?? null, fn ($query, $group) => match ($group) {
                'to_collect' => $query->toCollect(),
                'claims' => $query->whereHas('claims', $isOpen),
                default => $query->whereIn('status', self::GROUPS[$group]),
            })
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['search'] ?? null, fn ($query, $text) => $query->where(function (Builder $query) use ($text) {
                $this->search($query, $text, ['number', 'contact_name', 'contact_phone']);
                // 0550123456 trouve aussi +213 550 12 34 56
                if (strlen($key = Phone::key($text)) >= 6) {
                    $query->orWhere('phone_key', 'like', "%{$key}%");
                }
            }))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('created_at', '>=', now($timezone)->parse($date, $timezone)->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('created_at', '<=', now($timezone)->parse($date, $timezone)->endOfDay()->utc()));
        $counts = MarketOrder::toBase()->groupBy('status')->selectRaw('status, count(*) as count')->pluck('count', 'status');

        return MarketOrderResource::collection(
            // Celles qui attendent une reponse depuis le plus longtemps d'abord, le reste par date
            (clone $orders)->with('sale')->withCount(['items', 'claims as open_claims_count' => $isOpen])
                ->when(($filters['group'] ?? null) === 'pending', fn ($query) => $query->orderBy('created_at'), fn ($query) => $query->orderByDesc('created_at'))
                ->orderBy('id')->paginate($this->perPage($request))
        )->additional(['counts' => [
            ...array_map(fn (array $statuses) => (int) $counts->only($statuses)->sum(), self::GROUPS),
            'to_collect' => MarketOrder::toCollect()->count(),
            'claims' => MarketOrder::whereHas('claims', $isOpen)->count(),
        ]]);
    }

    public function show(Workspace $workspace, string $order): MarketOrderResource
    {
        return $this->resource(MarketOrder::findOrFail($order));
    }

    public function updateStatus(Request $request, Workspace $workspace, string $order): MarketOrderResource
    {
        $isDelivered = $request->input('status') === 'delivered';
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(MarketOrder::NEXT))],
            // Montre a l'acheteur
            'reason' => ['nullable', 'required_if:status,refused,cancelled', 'string', 'max:500'],
            ...$this->parcelRules(),
            'payment' => [$isDelivered ? 'nullable' : 'prohibited', 'array'],
            'payment.payment_method_id' => ['required_with:payment', ...InWorkspace::shared('payment_methods')],
            'payment.amount' => ['required_with:payment', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'payment.payment_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'payment.reference' => ['nullable', 'string', 'max:150'],
        ]);
        if (($data['payment'] ?? null) && !$request->user()->currentWorkspaceMembership->role->hasPermissionTo('manage_sale_payments')) {
            throw new ApiException(403, 'ACCESS_DENIED', 'This action requires the following permission: manage_sale_payments');
        }

        return $this->resource($this->orders->change($order, array_filter($data, fn (mixed $value) => $value !== null), $request->user()));
    }

    /** Reponse de la boutique a une reclamation, lue par l'acheteur et par l'administration. */
    public function answerClaim(Request $request, CaseService $cases, Workspace $workspace, string $order): MarketOrderResource
    {
        $data = $request->validate(['message' => ['required', 'string', 'max:1000']]);
        $order = MarketOrder::findOrFail($order);
        $cases->reply($order->claims()->firstOrFail(), 'merchant', $data['message'], $request->user());

        return $this->resource($order);
    }

    /** Transporteur et numero de colis, connus parfois apres le depart. Rien n'est verifie aupres du transporteur. */
    public function updateParcel(Request $request, Workspace $workspace, string $order): MarketOrderResource
    {
        $data = $request->validate($this->parcelRules());
        $order = MarketOrder::findOrFail($order);

        if ($order->status !== 'shipped') {
            throw new ApiException(409, 'INVALID_TRANSITION', 'Only an order on its way has a parcel.');
        }
        $order->update(['carrier' => $data['carrier'] ?? null, 'tracking_number' => $data['tracking_number'] ?? null]);

        return $this->resource($order);
    }

    /** @return array<string, list<string>> */
    private function parcelRules(): array
    {
        return ['carrier' => ['nullable', 'string', 'max:80'], 'tracking_number' => ['nullable', 'string', 'max:80']];
    }

    private function resource(MarketOrder $order): MarketOrderResource
    {
        $order->refresh()->load(['sale', 'customer', 'warehouse', 'events.user', 'items.product', 'items.listing.images', 'claims.messages']);

        // Une correction de stock a pu entamer les pieces reservees : le commercant le sait avant d'accepter
        if ($order->status === 'pending' && $order->warehouse_id) {
            $needed = $order->items->groupBy(fn ($item) => "{$item->product_id} {$item->variant_id}");
            $ledger = app(StockLedger::class);
            foreach ($needed as $items) {
                $item = $items->first();
                $isShort = $item->product->track_inventory && $ledger->onHand($item->product_id, $item->variant_id, $order->warehouse_id)->isLessThan($items->sum('quantity_base'));
                $items->each->setAttribute('is_short', $isShort);
            }
        }

        return new MarketOrderResource($order);
    }
}
