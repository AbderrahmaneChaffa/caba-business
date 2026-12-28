<?php

namespace App\Market;

use App\Exceptions\ApiException;
use App\Models\Listing;
use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Models\Store;
use App\Models\User;
use App\Services\Notifier;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Signalements et reclamations. L'administration ecoute et tranche ; elle ne touche ni a la commande, ni a la
 * vente, ni au stock : rembourser ou reprendre un article reste une decision de la boutique, dans ses ventes.
 */
class CaseService
{
    /** Au-dela, un signalement de plus n'apprend rien, et un robot remplirait la table. */
    private const OPEN_REPORTS = 20;

    private const MAX_MESSAGES = 40;

    public function __construct(private readonly Notifier $notifier, private readonly OrderMails $mails)
    {
    }

    /** La boutique n'en sait rien : elle pourrait chercher qui l'a signalee. */
    public function report(Store $store, ?Listing $listing, string $reason, ?string $message, ?User $user): void
    {
        CurrentWorkspace::everywhere(function () use ($store, $listing, $reason, $message, $user) {
            $open = MarketCase::withoutGlobalScope('workspace')->where('kind', 'report')->where('status', 'open')->where('store_id', $store->id)
                ->when($listing, fn ($query) => $query->where('listing_id', $listing->id), fn ($query) => $query->whereNull('listing_id'))->count();

            if ($open < self::OPEN_REPORTS) {
                MarketCase::create([
                    'workspace_id' => $store->workspace_id, 'store_id' => $store->id, 'listing_id' => $listing?->id, 'user_id' => $user?->id,
                    'kind' => 'report', 'subject' => $listing->title ?? $store->name, 'reason' => $reason, 'message' => $message,
                ]);
            }
        });
    }

    /** A appeler dans l'espace de la commande (OrderAccess::inside), une fois l'acheteur reconnu. */
    public function claim(MarketOrder $order, string $reason, string $message, ?User $user): void
    {
        DB::transaction(function () use ($order, $reason, $message, $user) {
            $order = MarketOrder::lockForUpdate()->findOrFail($order->id);

            if (!$order->isClaimable()) {
                throw new ApiException(409, 'CLAIM_NOT_POSSIBLE', 'This order cannot be disputed now.');
            }
            MarketCase::create([
                'workspace_id' => $order->workspace_id, 'store_id' => $order->store_id, 'order_id' => $order->id, 'user_id' => $user?->id,
                'kind' => 'claim', 'subject' => $order->number, 'reason' => $reason, 'message' => $message,
            ]);
            $this->tellMerchant($order, 'opened');
        });
    }

    /**
     * Suite d'une reclamation ouverte. Les deux autres parties en sont prevenues, jamais l'auteur.
     *
     * @param  'buyer'|'merchant'|'platform'  $author
     */
    public function reply(MarketCase $case, string $author, string $body, ?User $user): MarketCase
    {
        return $this->change($case, function (MarketCase $case) use ($author, $body, $user) {
            if ($case->messages()->count() >= self::MAX_MESSAGES) {
                throw new ApiException(409, 'CLAIM_TOO_LONG', 'This claim has too many messages.');
            }
            $case->messages()->create(['workspace_id' => $case->workspace_id, 'author' => $author, 'user_id' => $user?->id, 'body' => $body]);
            $case->touch();

            return [$author, $author === 'platform' ? 'platform' : 'message', 'claim_reply'];
        });
    }

    /** L'acheteur n'a plus de probleme. */
    public function settle(MarketCase $case): MarketCase
    {
        return $this->change($case, function (MarketCase $case) {
            $case->update(['status' => 'resolved', 'closed_by' => 'buyer', 'closed_at' => now()]);

            return ['buyer', 'settled', null];
        });
    }

    /**
     * Fin decidee par l'administration. L'explication est lue par l'acheteur et la boutique dans une reclamation ;
     * dans un signalement, elle reste interne.
     *
     * @param  'resolved'|'dismissed'  $status
     */
    public function decide(MarketCase $case, string $status, string $decision, User $user): MarketCase
    {
        return $this->change($case, function (MarketCase $case) use ($status, $decision, $user) {
            $case->update(['status' => $status, 'closed_by' => 'platform', 'closed_at' => now(), 'decision' => $decision, 'decided_by' => $user->id]);

            return ['platform', 'closed', 'claim_closed'];
        });
    }

    /** @param  callable(MarketCase): array{string, string, ?string}  $work  rend l'auteur, ce que lit la boutique, et l'e-mail de l'acheteur */
    private function change(MarketCase $case, callable $work): MarketCase
    {
        [$case, $order, $mail] = DB::transaction(function () use ($case, $work) {
            // L'administration agit hors de tout espace
            $case = MarketCase::withoutGlobalScope('workspace')->lockForUpdate()->findOrFail($case->id);
            if ($case->status !== 'open') {
                throw new ApiException(409, 'CASE_CLOSED', 'This case is closed.');
            }
            [$author, $action, $mail] = $work($case);
            $order = $case->order_id ? MarketOrder::withoutGlobalScope('workspace')->findOrFail($case->order_id) : null;

            if ($order && $author !== 'merchant') {
                $this->tellMerchant($order, $action);
            }

            return [$case, $order, $author === 'buyer' ? null : $mail];
        });
        if ($order && $mail) {
            DB::afterCommit(fn () => OrderAccess::inside($order, fn () => $this->mails->claim($order, $mail)));
        }

        return $case->refresh();
    }

    /** @param  'opened'|'message'|'platform'|'settled'|'closed'  $action */
    private function tellMerchant(MarketOrder $order, string $action): void
    {
        $this->notifier->tell($order->workspace_id, 'market_claim', ['order_id' => $order->id, 'number' => $order->number, 'action' => $action]);
    }
}
