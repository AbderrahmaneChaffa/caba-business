<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Http\Resources\ExpensePart;
use App\Models\Currency;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Trip;
use App\Models\User;
use Brick\Math\BigDecimal;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Enregistrement, approbation et annulation des depenses.
 */
class ExpenseService
{
    public function __construct(
        private readonly ExchangeRateService $rates,
        private readonly CostUpdater $costs,
        private readonly CodeGenerator $codes,
        private readonly Notifier $notifier,
    ) {
    }

    /**
     * Cree ou modifie une depense. Saisie par une personne qui peut approuver, elle est approuvee aussitot ;
     * sinon elle attend, y compris quand une depense deja approuvee est modifiee.
     *
     * @param  array<string, mixed>  $data
     */
    public function save(?string $id, array $data, User $user, bool $canApprove): Expense
    {
        return $this->transaction($id, $data, function (Expense $expense) use ($data, $user, $canApprove) {
            if ($expense->exists) {
                $expense->ensureStatus('submitted', 'approved', 'rejected');
            }
            $before = $expense->only(['trip_id', 'purchase_id']);
            $wasStatus = $expense->exists ? $expense->status : null; // « submitted » est aussi la valeur par defaut

            $expense->fill(Arr::except($data, ['exchange_rate', 'parts']));
            $this->attach($expense);

            if (isset($data['exchange_rate']) || !$expense->exists || $expense->isDirty('currency_id')) {
                $expense->fill($this->rates->resolve(
                    Currency::findOrFail($expense->currency_id),
                    $expense->expense_date->toDateString(),
                    $expense->trip,
                    $data['exchange_rate'] ?? null,
                ));
            }
            $expense->amount_dzd = (string) $this->rates->amount(BigDecimal::of($expense->amount)->multipliedBy($expense->exchange_rate));
            $this->checkAllocation($expense, $data);

            if (!$expense->exists) {
                $expense->code ??= $this->codes->next(Expense::class, 'EXP');
                $expense->created_by = $user->id;
            }
            $expense->fill($canApprove ? $this->approval($expense, $user) : [
                'status' => 'submitted', 'approved_by' => null, 'approved_at' => null,
                'rejected_by' => null, 'rejected_at' => null, 'rejection_reason' => null,
            ]);
            $expense->save();
            $this->tell($expense, $wasStatus, $user);

            return $this->refresh($expense, $before);
        });
    }

    /** @param  array{allocation_type: string, parts?: list<array{purchase_item_id: string, amount: string}>}  $data */
    public function allocate(string $id, array $data): Expense
    {
        return $this->transaction($id, [], function (Expense $expense) use ($data) {
            $expense->ensureStatus('submitted', 'approved');

            if (!$expense->trip_id && !$expense->purchase_id && $data['allocation_type'] !== 'none') {
                throw ValidationException::withMessages(['allocation_type' => __('validation.expense_unattached')]);
            }
            $expense->allocation_type = $data['allocation_type'];
            $this->checkAllocation($expense, $data);
            $expense->save();

            return $this->refresh($expense);
        });
    }

    public function approve(string $id, User $user): Expense
    {
        return $this->change($id, $user, ['submitted', 'rejected'], fn (Expense $expense) => $this->approval($expense, $user));
    }

    public function reject(string $id, string $reason, User $user): Expense
    {
        return $this->change($id, $user, ['submitted'], fn () => [
            'status' => 'rejected', 'rejected_by' => $user->id, 'rejected_at' => now(), 'rejection_reason' => $reason,
        ]);
    }

    /** Une depense approuvee ne s'efface pas : elle s'annule et reste visible. */
    public function cancel(string $id, string $reason, User $user): Expense
    {
        return $this->change($id, $user, ['approved'], fn () => [
            'status' => 'cancelled', 'cancelled_by' => $user->id, 'cancelled_at' => now(), 'cancel_reason' => $reason,
        ]);
    }

    /** Une saisie jamais approuvee n'a pese sur aucun cout : elle peut disparaitre. */
    public function delete(string $id): void
    {
        $this->transaction($id, [], function (Expense $expense) {
            if (!in_array($expense->status, ['submitted', 'rejected'], true)) {
                throw new ApiException(409, 'IN_USE', 'An approved expense cannot be deleted. Cancel it instead.');
            }
            $expense->delete();

            return $expense;
        });
    }

    /**
     * @param  array{trip_id?: ?string, purchase_id?: ?string, amount: string, allocation_type: string, parts?: list<array{purchase_item_id: string, amount: string}>}  $data
     * @return array{issue: ?string, products: list<string>, items: list<array<string, mixed>>}
     */
    public function preview(array $data): array
    {
        $expense = new Expense([
            ...Arr::except($data, 'parts'),
            'amount_dzd' => $data['amount'], // le partage est le meme dans toute devise
            'allocation_rules' => $this->manualParts($data),
        ]);
        $items = $this->costs->items($expense)->load(['purchase', 'product.baseUnit', 'variant']);
        ['issue' => $issue, 'products' => $products, 'parts' => $parts] = $this->costs->plan($expense, $items);

        return ['issue' => $issue, 'products' => $products, 'items' => $items->map(fn (PurchaseItem $item) => [
            ...ExpensePart::describe($item),
            'amount' => isset($parts[$item->id]) ? (string) $parts[$item->id]['amount'] : null,
        ])->values()->all()];
    }

    /**
     * Ouvre la depense sous verrou, son achat et son voyage d'abord (ordre explique dans CostUpdater).
     *
     * @param  array<string, mixed>  $data
     * @param  \Closure(Expense): Expense  $work
     */
    private function transaction(?string $id, array $data, \Closure $work): Expense
    {
        return DB::transaction(function () use ($id, $data, $work) {
            $current = $id ? Expense::findOrFail($id) : new Expense();
            Purchase::withTrashed()->whereIn('id', array_filter([$current->purchase_id, $data['purchase_id'] ?? null]))
                ->orderBy('id')->lock('for no key update')->get(['id']);
            $this->costs->lockTrips($current->trip_id, $data['trip_id'] ?? null);

            return $work($id ? Expense::lockForUpdate()->findOrFail($id) : $current);
        }, 3);
    }

    /** @param  list<string>  $from */
    private function change(string $id, User $user, array $from, \Closure $changes): Expense
    {
        return $this->transaction($id, [], function (Expense $expense) use ($user, $from, $changes) {
            $expense->ensureStatus(...$from);
            $wasStatus = $expense->status;
            $expense->update($changes($expense));
            $this->tell($expense, $wasStatus, $user);

            return $this->refresh($expense);
        });
    }

    /** Ceux qui approuvent apprennent qu'une depense attend ; son auteur, ce qu'elle devient. */
    private function tell(Expense $expense, ?string $wasStatus, User $by): void
    {
        if ($expense->status === $wasStatus) {
            return;
        }
        $facts = [
            'expense_id' => $expense->id, 'code' => $expense->code, 'by' => $by->name,
            'amount' => (string) $expense->amount, 'currency' => Currency::whereKey($expense->currency_id)->value('code'),
        ];
        if ($expense->status === 'submitted') {
            $this->notifier->tell($expense->workspace_id, 'expense_submitted', $facts, except: $by->id);
        } elseif ($expense->created_by && $expense->created_by !== $by->id) {
            $this->notifier->tell($expense->workspace_id, 'expense_decided', [
                ...$facts, 'decision' => $expense->status, 'reason' => $expense->rejection_reason ?? $expense->cancel_reason,
            ], only: $expense->created_by);
        }
    }

    /** @return array<string, mixed> */
    private function approval(Expense $expense, User $user): array
    {
        return $expense->status === 'approved' ? [] : [
            'status' => 'approved', 'approved_by' => $user->id, 'approved_at' => now(),
            'rejected_by' => null, 'rejected_at' => null, 'rejection_reason' => null,
        ];
    }

    /** Une depense propre a un achat appartient au voyage de celui-ci. */
    private function attach(Expense $expense): void
    {
        if ($expense->purchase_id) {
            $purchase = Purchase::findOrFail($expense->purchase_id);
            if ($expense->isDirty('purchase_id') && $purchase->status === 'cancelled') {
                throw new ApiException(409, 'PURCHASE_LOCKED', 'This purchase is cancelled and accepts no more expenses.');
            }
            $expense->trip_id = $purchase->trip_id;
        } elseif ($expense->isDirty('trip_id')) {
            Trip::open($expense->trip_id);
        }
        $expense->unsetRelation('trip');
    }

    /**
     * Methode par defaut, parts saisies et refus explique quand la base de calcul manque.
     *
     * @param  array<string, mixed>  $data
     */
    private function checkAllocation(Expense $expense, array $data): void
    {
        if (!$expense->trip_id && !$expense->purchase_id) {
            $expense->allocation_type = 'none';
        } elseif (!isset($data['allocation_type']) && !$expense->getOriginal('trip_id') && !$expense->getOriginal('purchase_id')) {
            $expense->allocation_type = $this->usualMethod($expense);
        }
        if ($expense->allocation_type !== 'manual') {
            $expense->allocation_rules = null;
        } elseif (isset($data['parts'])) {
            $expense->allocation_rules = $this->manualParts($data);
        }

        // Sans choix de repartition, une base devenue incomplete se signale sans bloquer la saisie
        if (!isset($data['allocation_type'])) {
            return;
        }
        ['issue' => $issue, 'products' => $products] = $this->costs->plan($expense);

        if ($issue === 'manual_outdated') {
            throw ValidationException::withMessages(['parts' => __('validation.parts_mismatch', ['total' => rtrim(rtrim($expense->amount, '0'), '.')])]);
        }
        if ($issue && $products) {
            throw ValidationException::withMessages(['allocation_type' => __("validation.{$issue}", ['products' => implode(', ', array_slice($products, 0, 5))])]);
        }
    }

    /** Methode habituelle de la categorie si les fiches des produits la permettent, sinon la valeur. */
    private function usualMethod(Expense $expense): string
    {
        $expense->allocation_type = ExpenseCategory::findOrFail($expense->expense_category_id)->allocation_type;
        $usable = Str::startsWith($expense->allocation_type, 'proportional_')
            && !in_array($this->costs->plan($expense)['issue'], ['missing_weight', 'missing_volume'], true);

        return $usable ? $expense->allocation_type : 'proportional_value';
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, string>|null
     */
    private function manualParts(array $data): ?array
    {
        return isset($data['parts']) ? array_column($data['parts'], 'amount', 'purchase_item_id') : null;
    }

    /** @param  array{trip_id?: ?string, purchase_id?: ?string}  $before */
    private function refresh(Expense $expense, array $before = []): Expense
    {
        $this->costs->refresh([$expense->trip_id, $before['trip_id'] ?? null], [$expense->purchase_id, $before['purchase_id'] ?? null], $expense->id);

        return $expense->refresh();
    }
}
