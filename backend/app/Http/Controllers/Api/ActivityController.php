<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models;
use App\Models\AuditLog;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** Journal de l'espace : qui a ajoute, modifie ou supprime quoi. Lecture seule, par personne. */
class ActivityController extends Controller
{
    /** Fiches suivies. Leurs lignes (articles, parts, conditionnements) sont enregistrees mais pas listees ici. */
    private const TYPES = [
        'trip' => 'trip',
        'purchase' => 'purchase',
        Models\PurchasePayment::class => 'payment',
        'expense' => 'expense',
        'currency_exchange' => 'exchange',
        Models\ExchangeRate::class => 'rate',
        'supplier' => 'supplier',
        'product' => 'product',
        Models\Document::class => 'document',
        Models\ProductCategory::class => 'category',
        Models\ExpenseCategory::class => 'category',
        Models\Unit::class => 'unit',
        Models\Currency::class => 'currency',
        Models\PaymentMethod::class => 'paymentMethod',
        Models\WorkspaceMember::class => 'member',
        Models\WorkspaceInvitation::class => 'invitation',
        Models\Role::class => 'role',
        'workspace' => 'workspace',
    ];

    /** Premiere valeur connue : la fiche elle-meme, sinon ce que le journal en a garde. */
    private const LABELS = ['code', 'file_name', 'email', 'name', 'symbol'];

    public function __invoke(Request $request, Workspace $workspace): JsonResponse
    {
        $request->validate(['user_id' => ['sometimes', 'uuid']]);

        $page = AuditLog::query()
            ->whereIn('auditable_type', array_keys(self::TYPES))
            ->when($request->user_id, fn ($query, $user) => $query->where('user_id', $user))
            ->with(['user', 'auditable' => fn (MorphTo $morph) => $morph->withTrashed()->morphWith([
                Models\WorkspaceMember::class => ['user'],
                Models\ExchangeRate::class => ['currency'],
                Models\PurchasePayment::class => ['purchase'],
            ])])
            ->latest('created_at')->orderByDesc('id')
            ->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'type' => self::TYPES[$log->auditable_type],
                'event' => $log->event,
                'label' => $this->label($log),
                'user' => $log->user?->only(['id', 'name']),
                'at' => $log->created_at,
            ]),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    private function label(AuditLog $log): ?string
    {
        $model = $log->auditable;

        return match (true) {
            $model instanceof Models\WorkspaceMember => $model->user?->name,
            $model instanceof Models\ExchangeRate => $model->currency?->code,
            $model instanceof Models\PurchasePayment => $model->purchase?->code,
            default => collect([$model?->getAttributes(), $log->new_values, $log->old_values])
                ->map(fn (?array $values) => collect(self::LABELS)->map(fn (string $key) => $values[$key] ?? null)->first(fn ($value) => $value !== null))
                ->first(fn ($label) => $label !== null),
        };
    }
}
