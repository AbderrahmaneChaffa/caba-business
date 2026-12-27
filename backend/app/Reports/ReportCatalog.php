<?php

namespace App\Reports;

use App\Models\Role;
use Illuminate\Auth\Access\AuthorizationException;

/** Rapports disponibles, dans l'ordre de la page. */
final class ReportCatalog
{
    private const REPORTS = [
        'result' => ResultReport::class,
        'trips' => TripsReport::class,
        'cash' => CashReport::class,
        'sales' => SalesReport::class,
        'purchases' => PurchasesReport::class,
        'expenses' => ExpensesReport::class,
        'exchange' => ExchangeReport::class,
        'corrections' => CorrectionsReport::class,
        'receivables' => ReceivablesReport::class,
        'payables' => PayablesReport::class,
        'statement' => StatementReport::class,
        'stock' => StockReport::class,
        'customers' => CustomersReport::class,
        'suppliers' => SuppliersReport::class,
        'products' => ProductsReport::class,
    ];

    /** @return array<string, Report> ceux que ce role peut lire */
    public static function for(Role $role): array
    {
        return array_map(
            fn (string $class) => app()->make($class, ['role' => $role]),
            array_filter(self::REPORTS, fn (string $class) => $class::isFor($role)),
        );
    }

    public static function find(string $key, Role $role): Report
    {
        $class = self::REPORTS[$key] ?? abort(404);

        if (!$class::isFor($role)) {
            throw new AuthorizationException('Your role does not give access to this report.');
        }

        return app()->make($class, ['role' => $role]);
    }

    /** @return list<string> */
    public static function keys(): array
    {
        return array_keys(self::REPORTS);
    }

    public static function keyOf(string $class): string
    {
        return array_search($class, self::REPORTS, true);
    }
}
