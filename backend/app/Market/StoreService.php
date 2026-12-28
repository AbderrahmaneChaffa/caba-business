<?php

namespace App\Market;

use App\Exceptions\ApiException;
use App\Models\Store;
use App\Models\SystemSetting;
use App\Models\Workspace;
use App\Services\Notifier;
use App\Services\PlanLimits;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Vie d'une boutique : ouverture, fermeture, controle de l'administration, visibilite. */
class StoreService
{
    public const FEATURE = 'online_store';

    /** Ce que le commercant peut faire : action => [etats de depart, etat d'arrivee]. */
    private const MERCHANT = [
        'submit' => [['draft'], 'pending'],
        'withdraw' => [['pending'], 'draft'],
        'close' => [['active'], 'closed'],
        'reopen' => [['closed'], 'active'],
    ];

    private const PLATFORM = [
        'approve' => [['pending'], 'active'],
        'send_back' => [['pending'], 'draft'],
        'suspend' => [['pending', 'active', 'closed'], 'suspended'],
        'restore' => [['suspended'], 'active'],
    ];

    public function __construct(private readonly PlanLimits $limits, private readonly Notifier $notifier, private readonly ListingService $listings)
    {
    }

    /** @param  array<string, mixed>  $data */
    public function save(Workspace $workspace, array $data): Store
    {
        return DB::transaction(function () use ($workspace, $data) {
            // Deux premieres saisies simultanees : la seconde modifie la boutique de la premiere
            $this->limits->lock($workspace->id);
            $store = Store::lockForUpdate()->first() ?? new Store();

            // Une adresse deja partagee ne change plus : les liens et les favoris des acheteurs seraient perdus
            if ($store->opened_at && isset($data['slug']) && $data['slug'] !== $store->slug) {
                throw ValidationException::withMessages(['slug' => __('validation.store_slug_locked')]);
            }
            $store->fill($data)->save();
            if ($store->wasChanged('warehouse_id')) {
                $this->listings->warehouseChanged($store);
            }

            if (in_array($store->status, ['pending', 'active'], true) && $missing = $this->missing($store)) {
                // Une boutique ouverte ne peut pas perdre ce qu'un acheteur doit y trouver
                throw ValidationException::withMessages([$missing[0] => __('validation.store_incomplete')]);
            }

            return $store->refresh();
        });
    }

    /** @param  list<array<string, mixed>>  $rates */
    public function saveRates(array $rates): Store
    {
        return DB::transaction(function () use ($rates) {
            $store = Store::lockForUpdate()->first() ?? Store::mine();
            $current = $store->deliveryRates()->get()->keyBy('wilaya');
            $wanted = collect($rates)->keyBy('wilaya');
            $current->diffKeys($wanted)->each->delete();

            foreach ($wanted as $wilaya => $rate) {
                ($current->get($wilaya) ?? $store->deliveryRates()->make(['wilaya' => $wilaya]))
                    ->fill(['fee' => $rate['fee'], 'days_min' => $rate['days_min'] ?? null, 'days_max' => $rate['days_max'] ?? null])->save();
            }
            if (in_array($store->status, ['pending', 'active'], true) && $this->missing($store)) {
                throw ValidationException::withMessages(['rates' => __('validation.store_incomplete')]);
            }

            return $store->refresh();
        });
    }

    /** Demande du commercant : ouvrir, retirer sa demande, fermer, rouvrir. */
    public function change(string $action): Store
    {
        return DB::transaction(function () use ($action) {
            $store = Store::lockForUpdate()->first() ?? Store::mine();
            $status = $this->next($store, self::MERCHANT, $action);

            if (in_array($action, ['submit', 'reopen'], true) && $missing = $this->missing($store)) {
                throw new ApiException(422, 'STORE_INCOMPLETE', 'The store is missing information.', ['missing' => $missing]);
            }
            if ($action === 'submit' && !SystemSetting::current()['market_review_stores']) {
                $status = 'active';
            }

            return $this->apply($store, $status, null);
        });
    }

    /**
     * Decision de l'administration. Le commercant en est prevenu, avec le motif.
     *
     * @param  key-of<self::PLATFORM>  $action
     */
    public function decide(string $id, string $action, ?string $reason): Store
    {
        return DB::transaction(function () use ($id, $action, $reason) {
            $store = Store::withoutGlobalScope('workspace')->lockForUpdate()->findOrFail($id);
            $before = $store->status;
            $store = $this->apply($store, $this->next($store, self::PLATFORM, $action), $action === 'approve' || $action === 'restore' ? null : $reason);
            $this->notifier->tell($store->workspace_id, 'store_status', ['store' => $store->name, 'action' => $action, 'from' => $before, 'reason' => $store->status_reason]);

            return $store;
        });
    }

    /**
     * Ce qui manque pour ouvrir, dans l'ordre du formulaire.
     *
     * @return list<string>
     */
    public function missing(Store $store): array
    {
        $needed = array_filter(['name', 'phone', 'wilaya', 'address'], fn (string $field) => blank($store->$field));

        if (!$store->delivery_enabled && !$store->pickup_enabled) {
            $needed[] = 'fulfilment';
        }
        if ($store->delivery_enabled && !$store->deliveryRates()->exists()) {
            $needed[] = 'rates';
        }

        return array_values($needed);
    }

    /**
     * Recalcule ce que voient les visiteurs. A appeler des que la boutique, l'espace, son abonnement ou son
     * offre change : une boutique dont l'abonnement est impaye disparait, et revient avec lui.
     */
    public function refresh(string $workspaceId): void
    {
        $store = Store::withoutGlobalScope('workspace')->where('workspace_id', $workspaceId)->first();

        if ($store && $store->is_open !== $isOpen = $this->isVisible($store)) {
            // Hors journal : c'est une consequence, deja ecrite ailleurs
            Store::withoutGlobalScope('workspace')->whereKey($store->id)->toBase()->update(['is_open' => $isOpen]);
        }
    }

    private function isVisible(Store $store): bool
    {
        $workspace = Workspace::withTrashed()->with('currentSubscription.plan')->find($store->workspace_id);

        return $store->status === 'active' && $workspace?->access() === 'full' && $this->limits->includes($workspace, self::FEATURE);
    }

    private function apply(Store $store, string $status, ?string $reason): Store
    {
        $store->fill([
            'status' => $status,
            'status_reason' => $reason,
            'submitted_at' => $status === 'pending' ? now() : $store->submitted_at,
            'opened_at' => $status === 'active' ? $store->opened_at ?? now() : $store->opened_at,
        ]);
        $store->is_open = $this->isVisible($store);
        $store->save();

        return $store->refresh();
    }

    /** @param  array<string, array{list<string>, string}>  $transitions */
    private function next(Store $store, array $transitions, string $action): string
    {
        [$from, $to] = $transitions[$action];

        if (!in_array($store->status, $from, true)) {
            throw new ApiException(409, 'INVALID_TRANSITION', "This action is not possible for a store that is {$store->status}.");
        }

        return $to;
    }
}
