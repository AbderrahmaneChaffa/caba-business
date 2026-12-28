<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Market\PublicImages;
use App\Market\StoreService;
use App\Market\Wilayas;
use App\Models\Store;
use App\Models\StoreDeliveryRate;
use App\Models\SystemSetting;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\PlanLimits;
use App\Support\CurrentWorkspace;
use App\Support\InvoiceSettings;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** Boutique en ligne de l'espace, vue par le commercant. Il n'y en a qu'une : aucun identifiant n'est demande. */
class StoreController extends Controller
{
    private const IMAGES = ['logo', 'banner'];

    public function __construct(private readonly StoreService $stores, private readonly PublicImages $images, private readonly PlanLimits $limits)
    {
    }

    public function show(Workspace $workspace): JsonResponse
    {
        return $this->current($workspace, Store::first());
    }

    public function update(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'slug' => ['required', 'string', 'min:3', 'max:60', 'regex:/^[a-z0-9]+(-[a-z0-9]+)*$/', $this->freeAddress($workspace)],
            'headline' => ['nullable', 'string', 'max:140'],
            'description' => ['nullable', 'string', 'max:3000'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9 +().-]{9,}$/'],
            'whatsapp' => ['nullable', 'string', 'max:30', 'regex:/^[0-9 +().-]{9,}$/'],
            'email' => ['nullable', 'email', 'max:191'],
            'wilaya' => ['nullable', ...Wilayas::RULE],
            'commune' => ['nullable', 'string', 'max:80'],
            'address' => ['nullable', 'string', 'max:255'],
            'legal_name' => ['nullable', 'string', 'max:191'],
            'registry_number' => ['nullable', 'string', 'max:60'],
            'tax_number' => ['nullable', 'string', 'max:60'],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', softDeletes: true)],
            'delivery_enabled' => ['required', 'boolean'],
            'delivery_note' => ['nullable', 'string', 'max:500'],
            'free_delivery_from' => ['nullable', 'decimal:0,2', 'gt:0', 'lt:1000000000'],
            'pickup_enabled' => ['required', 'boolean'],
            'pickup_note' => ['nullable', 'string', 'max:500'],
        ]);

        return $this->current($workspace, $this->stores->save($workspace, $data));
    }

    public function updateRates(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'rates' => ['present', 'array', 'list', 'max:69'],
            'rates.*.wilaya' => ['required', 'distinct', ...Wilayas::RULE],
            'rates.*.fee' => ['required', 'decimal:0,2', 'gte:0', 'lt:1000000'],
            'rates.*.days_min' => ['nullable', 'integer', 'between:0,60'],
            'rates.*.days_max' => ['nullable', 'integer', 'between:0,60', 'gte:rates.*.days_min'],
        ]);

        return $this->current($workspace, $this->stores->saveRates($data['rates']));
    }

    public function updateStatus(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate(['action' => ['required', 'in:submit,withdraw,close,reopen']]);

        return $this->current($workspace, $this->stores->change($data['action']));
    }

    public function storeImage(Request $request, Workspace $workspace, string $place): JsonResponse
    {
        $request->validate(['file' => PublicImages::rules()]);
        $store = Store::mine();
        $new = $this->images->store($request->file('file'), 'stores');

        return $this->replaceImage($workspace, $store, $place, $new['path']);
    }

    public function destroyImage(Workspace $workspace, string $place): JsonResponse
    {
        return $this->replaceImage($workspace, Store::mine(), $place, null);
    }

    /** Vue de l'espace, l'adresse d'une autre boutique semblerait libre : la base la lui cache. */
    private function freeAddress(Workspace $workspace): Closure
    {
        return function (string $attribute, mixed $slug, Closure $fail) use ($workspace) {
            $isTaken = CurrentWorkspace::everywhere(fn () => Store::withoutGlobalScope('workspace')->where('slug', $slug)->where('workspace_id', '<>', $workspace->id)->exists());
            if ($isTaken) {
                $fail(__('validation.store_slug_taken'));
            }
        };
    }

    private function replaceImage(Workspace $workspace, Store $store, string $place, ?string $path): JsonResponse
    {
        $old = $store->$place;
        $store->update([$place => $path]);
        $this->images->delete($old);

        return $this->current($workspace, $store);
    }

    private function current(Workspace $workspace, ?Store $store): JsonResponse
    {
        $settings = SystemSetting::current();

        return response()->json(['data' => [
            'store' => $store ? $this->format($store) : null,
            // Reprises de l'identite des factures, pour ne pas les saisir deux fois
            'suggestion' => $store ? null : $this->suggest($workspace),
            'is_included' => $this->limits->includes($workspace, StoreService::FEATURE),
            'market_open' => $settings['market_open'],
            'needs_review' => $settings['market_review_stores'],
        ]]);
    }

    /** @return array<string, mixed> */
    private function format(Store $store): array
    {
        return [
            ...$store->only([
                'id', 'slug', 'name', 'headline', 'description', 'status', 'status_reason', 'is_open', 'submitted_at', 'opened_at', 'phone', 'whatsapp', 'email',
                'wilaya', 'commune', 'address', 'legal_name', 'registry_number', 'tax_number', 'warehouse_id', 'delivery_enabled', 'delivery_note',
                'free_delivery_from', 'pickup_enabled', 'pickup_note',
            ]),
            ...Arr::map(array_combine(self::IMAGES, self::IMAGES), fn (string $image) => PublicImages::urls($store->$image)),
            'rates' => $store->deliveryRates()->get()->map(fn (StoreDeliveryRate $rate) => $rate->only(['wilaya', 'fee', 'days_min', 'days_max'])),
            'missing' => $this->stores->missing($store),
        ];
    }

    /** @return array<string, string|null> */
    private function suggest(Workspace $workspace): array
    {
        $identity = InvoiceSettings::get();

        return [
            'name' => $workspace->name,
            'phone' => $identity['phone'],
            'email' => $identity['email'],
            'address' => $identity['address'],
            'legal_name' => $identity['legal_name'],
            'registry_number' => $identity['registry'],
            'tax_number' => $identity['tax_id'],
        ];
    }
}
