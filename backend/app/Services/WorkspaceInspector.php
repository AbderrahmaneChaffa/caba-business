<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Ce que l'administration de la plateforme sait d'un espace.
 *
 * L'espace est toujours nomme dans la requete : aucun « espace courant » n'est etabli, donc aucune route
 * des commercants ne s'ouvre au SuperAdmin.
 */
class WorkspaceInspector
{
    private const LAST = 20;

    public function __construct(private readonly PlanLimits $limits)
    {
    }

    /**
     * Des nombres seulement : aucun montant, aucun nom de client, de fournisseur ou de produit.
     *
     * @return array<string, array{used: int, maximum: int|null}>
     */
    public function usage(Workspace $workspace): array
    {
        $limits = $this->limits->of($workspace);
        $count = fn (string $table) => DB::table($table)->where('workspace_id', $workspace->id)->whereNull('deleted_at')->count();
        $bytes = (int) DB::table('documents')->where('workspace_id', $workspace->id)->sum('file_size');

        return [
            'users' => ['used' => $workspace->members()->where('status', 'active')->count(), 'maximum' => $limits['max_users'] ?? null],
            'trips' => ['used' => $count('trips'), 'maximum' => $limits['max_trips'] ?? null],
            'products' => ['used' => $count('products'), 'maximum' => $limits['max_products'] ?? null],
            'purchases' => ['used' => $count('purchases'), 'maximum' => null],
            'expenses' => ['used' => $count('expenses'), 'maximum' => null],
            'ai_tokens' => app(Assistant::class)->usage($workspace),
            'storage_mb' => ['used' => (int) ceil($bytes / 1024 / 1024), 'maximum' => $limits['max_storage_mb'] ?? null],
        ];
    }

    /**
     * Dernieres operations et dernieres actions, en lecture. N'appeler qu'avec l'accord du commercant.
     *
     * @return array<string, mixed>
     */
    public function supportView(Workspace $workspace): array
    {
        $latest = fn (string $table, array $columns) => DB::table($table)
            ->where('workspace_id', $workspace->id)->whereNull('deleted_at')
            ->latest('created_at')->limit(self::LAST)->get($columns);

        return [
            'trips' => $latest('trips', ['code', 'name', 'status', 'departure_date as date']),
            'purchases' => $latest('purchases', ['code', 'status', 'order_date as date', 'total_amount_dzd as total_dzd']),
            'expenses' => $latest('expenses', ['code', 'description as name', 'status', 'expense_date as date', 'amount_dzd as total_dzd', 'allocation_issue']),
            'activity' => DB::table('audit_logs')->leftJoin('users', 'users.id', '=', 'audit_logs.user_id')
                ->where('audit_logs.workspace_id', $workspace->id)->whereIn('auditable_type', array_keys(AuditLog::TYPES))
                ->latest('audit_logs.created_at')->limit(self::LAST)
                ->get(['audit_logs.id', 'audit_logs.event', 'audit_logs.auditable_type as type', 'users.name as user', 'audit_logs.created_at as at'])
                ->map(fn (object $row) => [...(array) $row, 'type' => AuditLog::TYPES[$row->type]]),
        ];
    }
}
