<?php

namespace App\Support;

use Illuminate\Http\Request;

/** Espace dont l'essai ou la periode payee est finie : tout se consulte et s'exporte, rien ne s'enregistre. */
final class ReadOnlyAccess
{
    /** Ce qui permet de revenir a un acces complet, de rentrer dans une offre plus petite ou de partir. */
    private const ROUTES = [
        'workspaces.subscription.*', 'workspaces.payments.*', 'workspaces.switch', 'workspaces.destroy',
        'workspaces.members.update', 'workspaces.members.destroy', 'workspaces.invitations.destroy',
        'workspaces.support-accesses.update', 'workspaces.notifications.*', 'user.*', 'auth.*',
    ];

    /** Permissions qui servent aussi a consulter : les autres disparaissent de l'interface. */
    private const PERMISSIONS = [
        'export_reports', 'manage_customers', 'manage_exchange_rates', 'manage_invoices', 'manage_landed_costs',
        'manage_price_suggestions', 'manage_profitability', 'manage_subscription', 'manage_users', 'manage_workspace',
    ];

    public static function allows(Request $request): bool
    {
        return $request->isMethodSafe() || $request->routeIs(...self::ROUTES);
    }

    /**
     * @param  list<string>  $permissions
     * @return list<string>
     */
    public static function keep(array $permissions): array
    {
        return array_values(array_filter($permissions, fn (string $name) => str_starts_with($name, 'view_') || in_array($name, self::PERMISSIONS, true)));
    }
}
