<?php

namespace App\Http\Controllers\Api\Market;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Market\CaseService;
use App\Market\Cart;
use App\Market\Checkout;
use App\Market\OrderAccess;
use App\Market\OrderService;
use App\Market\Phone;
use App\Market\PublicOrder;
use App\Market\Wilayas;
use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Services\OnceOnly;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Panier et commandes d'un acheteur, avec ou sans compte. */
class OrderController extends Controller
{
    /** Preuve qu'une commande est a celui qui la lit. Dans un en-tete, elle n'entre dans aucun journal d'adresses. */
    public const KEY = 'X-Order-Key';

    public function __construct(private readonly OrderAccess $access)
    {
    }

    /** Relit le panier garde par le navigateur. Rien n'est enregistre ni reserve. */
    public function cart(Request $request, Cart $cart): JsonResponse
    {
        $data = $request->validate([...$this->cartRules(), 'lines' => ['present', 'array', 'list', 'max:' . config('market.max_lines')]]);
        ['baskets' => $baskets, 'gone' => $gone] = $cart->read(Cart::merge($data['lines']), $data['wilaya'] ?? null, $data['fulfilments'] ?? []);

        return response()->json(['data' => Cart::toPublic($baskets, $gone)]);
    }

    public function store(Request $request, Checkout $checkout): JsonResponse
    {
        $key = $request->header(OnceOnly::HEADER);
        if (!is_string($key) || !Str::isUuid($key)) {
            throw new ApiException(400, 'INVALID_IDEMPOTENCY_KEY', 'The Idempotency-Key header must be a UUID.');
        }
        $data = $request->validate([
            ...$this->cartRules(),
            'contact_name' => ['required', 'string', 'min:2', 'max:120'],
            'contact_phone' => ['required', ...Phone::rules()],
            'contact_email' => ['nullable', 'email', 'max:191'],
            'commune' => ['nullable', 'string', 'max:80'],
            'address' => ['nullable', 'string', 'max:255'],
            'note' => ['nullable', 'string', 'max:500'],
            'locale' => ['sometimes', 'in:fr,ar,en'],
            // Le total que la personne a sous les yeux : s'il a change, rien n'est enregistre
            'expected_total' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
        ]);
        $orders = $checkout->place($key, $data, $request->user('sanctum'));

        return response()->json(['data' => $orders->map(fn (MarketOrder $order) => [
            ...$order->only(['number', 'total', 'fulfilment']),
            'key' => OrderAccess::key($order),
            'store' => OrderAccess::inside($order, fn () => $order->store->name),
        ])], 201);
    }

    /** Numero et telephone, pour qui n'a plus le lien : rend la cle du lien. */
    public function find(Request $request): JsonResponse
    {
        $data = $request->validate(['number' => ['required', 'string', 'max:20'], 'phone' => ['required', ...Phone::RULE]]);
        $order = $this->access->byPhone($data['number'], $data['phone']);

        return response()->json(['data' => ['number' => $order->number, 'key' => OrderAccess::key($order)]]);
    }

    public function show(Request $request, string $number): JsonResponse
    {
        return $this->page($this->theirs($request, $number));
    }

    public function cancel(Request $request, OrderService $orders, string $number): JsonResponse
    {
        $order = $this->theirs($request, $number);

        return $this->page(OrderAccess::inside($order, fn () => $orders->cancelByBuyer($order->id, $request->user('sanctum'))));
    }

    /** Reclamation sur une commande acceptee. La boutique et l'administration la lisent. */
    public function claim(Request $request, CaseService $cases, string $number): JsonResponse
    {
        $order = $this->theirs($request, $number);
        $data = $request->validate(['reason' => ['required', Rule::in(MarketCase::CLAIM_REASONS)], ...$this->messageRules()]);
        OrderAccess::inside($order, fn () => $cases->claim($order, $data['reason'], $data['message'], $request->user('sanctum')));

        return $this->page($order)->setStatusCode(201);
    }

    public function answerClaim(Request $request, CaseService $cases, string $number): JsonResponse
    {
        $order = $this->theirs($request, $number);
        $data = $request->validate($this->messageRules());
        OrderAccess::inside($order, fn () => $cases->reply($order->claims()->firstOrFail(), 'buyer', $data['message'], $request->user('sanctum')));

        return $this->page($order);
    }

    /** L'acheteur dit que son probleme est regle. */
    public function settleClaim(Request $request, CaseService $cases, string $number): JsonResponse
    {
        $order = $this->theirs($request, $number);
        OrderAccess::inside($order, fn () => $cases->settle($order->claims()->firstOrFail()));

        return $this->page($order);
    }

    /** @return array<string, list<string>> */
    private function messageRules(): array
    {
        return ['message' => ['required', 'string', 'min:3', 'max:1000']];
    }

    private function theirs(Request $request, string $number): MarketOrder
    {
        return $this->access->byKey($number, (string) $request->header(self::KEY));
    }

    private function page(MarketOrder $order): JsonResponse
    {
        return response()->json(['data' => OrderAccess::inside($order, fn () => PublicOrder::page($order))]);
    }

    /** @return array<string, mixed> */
    private function cartRules(): array
    {
        return [
            'lines' => ['required', 'array', 'list', 'max:' . config('market.max_lines')],
            'lines.*.listing_id' => ['required', 'uuid'],
            'lines.*.variant_id' => ['nullable', 'uuid'],
            'lines.*.quantity' => ['required', 'integer', 'between:1,' . config('market.max_quantity')],
            'wilaya' => ['nullable', ...Wilayas::RULE],
            // adresse de la boutique => livraison ou retrait
            'fulfilments' => ['sometimes', 'array', 'max:' . config('market.max_lines')],
            'fulfilments.*' => ['in:delivery,pickup'],
        ];
    }
}
