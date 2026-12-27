<?php

use App\Http\Controllers\Api\Admin;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| is assigned the "api" middleware group. Enjoy building your API!
|
*/

// ========================================================================
// HEALTH CHECK
// ========================================================================
Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toISOString(),
        'version' => app()->version(),
    ]);
})->name('health');

// ========================================================================
// AUTHENTICATION (Public)
// ========================================================================
Route::prefix('auth')->group(function () {
    Route::post('/register', \App\Http\Controllers\Api\AuthController::class.'@register')->name('auth.register');
    Route::post('/login', \App\Http\Controllers\Api\AuthController::class.'@login')->name('auth.login');
    Route::post('/forgot-password', \App\Http\Controllers\Api\AuthController::class.'@forgotPassword')->name('auth.forgot-password');
    Route::post('/reset-password', \App\Http\Controllers\Api\AuthController::class.'@resetPassword')->name('auth.reset-password');
    Route::get('/verify-email/{id}', \App\Http\Controllers\Api\AuthController::class.'@verifyEmail')->name('auth.verify-email');
});

// Lien recu par e-mail : la personne invitee n'a pas forcement de compte
Route::get('/invitations/{token}', [\App\Http\Controllers\Api\InvitationAcceptanceController::class, 'show'])->name('invitations.show');

// Offres publiques (page d'accueil)
Route::get('/platform', [\App\Http\Controllers\Api\PlatformController::class, 'show'])->name('platform.show');
Route::get('/plans', [\App\Http\Controllers\Api\PlanController::class, 'index'])->name('plans.index');

// ========================================================================
// COMPTE (connecte ; adresse e-mail pas encore verifiee acceptee)
// ========================================================================
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [\App\Http\Controllers\Api\AuthController::class, 'logout'])->name('auth.logout');

    Route::middleware('active')->group(function () {
        Route::post('/invitations/{token}/accept', [\App\Http\Controllers\Api\InvitationAcceptanceController::class, 'accept'])->name('invitations.accept');
        Route::post('/auth/resend-verification', [\App\Http\Controllers\Api\AuthController::class, 'resendVerification'])->name('auth.resend-verification');
        Route::get('/user', [\App\Http\Controllers\Api\UserController::class, 'show'])->middleware('tenant:optional')->name('user.show');
    });
});

// ========================================================================
// COMPTE VERIFIE, HORS WORKSPACE
// ========================================================================
Route::middleware(['auth:sanctum', 'active', 'verified'])->group(function () {
    Route::put('/user', [\App\Http\Controllers\Api\UserController::class, 'update'])->name('user.update');
    Route::put('/user/password', [\App\Http\Controllers\Api\UserController::class, 'updatePassword'])->name('user.password');
    Route::post('/user/two-factor', [\App\Http\Controllers\Api\UserController::class, 'enableTwoFactor'])->name('user.two-factor.enable');
    Route::post('/user/two-factor/confirm', [\App\Http\Controllers\Api\UserController::class, 'confirmTwoFactor'])->name('user.two-factor.confirm');
    Route::delete('/user/two-factor', [\App\Http\Controllers\Api\UserController::class, 'disableTwoFactor'])->name('user.two-factor.disable');

    Route::get('/announcements', [\App\Http\Controllers\Api\PlatformController::class, 'announcements'])->name('announcements.index');

    Route::get('/workspaces', [\App\Http\Controllers\Api\WorkspaceController::class, 'index'])->name('workspaces.index');
    Route::post('/workspaces', [\App\Http\Controllers\Api\WorkspaceController::class, 'store'])->name('workspaces.store');
});

// ========================================================================
// ADMINISTRATION DE LA PLATEFORME (SuperAdmin, double authentification exigee)
// ========================================================================
Route::middleware(['auth:sanctum', 'active', 'verified', 'superadmin'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/overview', Admin\OverviewController::class)->name('overview');
    Route::get('/logs', Admin\LogController::class)->name('logs');

    Route::controller(Admin\UserController::class)->prefix('users')->name('users.')->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/{user}', 'show')->name('show');
        Route::put('/{user}/status', 'updateStatus')->name('status');
        Route::post('/{user}/verification', 'sendVerification')->name('verification');
        Route::post('/{user}/password-link', 'sendPasswordLink')->name('password-link');
        Route::delete('/{user}/sessions', 'closeSessions')->name('sessions');
        Route::delete('/{user}/two-factor', 'resetTwoFactor')->name('two-factor');
    });

    Route::controller(Admin\WorkspaceController::class)->prefix('workspaces')->name('workspaces.')->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/{workspace}', 'show')->name('show');
        Route::put('/{workspace}/status', 'updateStatus')->name('status');
    });
    Route::controller(Admin\SupportController::class)->prefix('workspaces/{workspace}/support')->name('support.')->group(function () {
        Route::get('/', 'show')->name('show');
        Route::post('/', 'store')->name('store');
        Route::delete('/', 'destroy')->name('destroy');
    });

    Route::get('/subscriptions', [Admin\SubscriptionController::class, 'index'])->name('subscriptions.index');
    Route::put('/subscriptions/{subscription}', [Admin\SubscriptionController::class, 'update'])->name('subscriptions.update');
    Route::get('/plans', [Admin\PlanController::class, 'index'])->name('plans.index');
    Route::put('/plans/{plan}', [Admin\PlanController::class, 'update'])->name('plans.update');
    Route::apiResource('announcements', Admin\AnnouncementController::class)->except('show');

    Route::controller(Admin\SystemController::class)->group(function () {
        Route::get('/system', 'show')->name('system');
        Route::post('/system/failed-jobs/{job}/retry', 'retry')->name('system.retry');
        Route::get('/settings', 'settings')->name('settings.show');
        Route::put('/settings', 'updateSettings')->name('settings.update');
    });
});

// ========================================================================
// WORKSPACE (membre actif obligatoire, verifie par « tenant »)
// ========================================================================
Route::middleware(['auth:sanctum', 'active', 'verified', 'tenant', 'workspace'])->group(function () {

    Route::get('/workspaces/{workspace}', [\App\Http\Controllers\Api\WorkspaceController::class, 'show'])->name('workspaces.show');
    Route::put('/workspaces/{workspace}', [\App\Http\Controllers\Api\WorkspaceController::class, 'update'])->middleware('permission:manage_workspace')->name('workspaces.update');
    Route::delete('/workspaces/{workspace}', [\App\Http\Controllers\Api\WorkspaceController::class, 'destroy'])->name('workspaces.destroy');
    Route::post('/workspaces/{workspace}/switch', [\App\Http\Controllers\Api\WorkspaceController::class, 'switch'])->name('workspaces.switch');

    Route::get('/workspaces/{workspace}/dashboard', [\App\Http\Controllers\Api\DashboardController::class, 'show'])->middleware('permission:view_dashboard')->name('workspaces.dashboard');

    // Lecture des donnees par le support : accordee ou refusee ici
    Route::controller(\App\Http\Controllers\Api\SupportAccessController::class)->prefix('/workspaces/{workspace}/support-accesses')->name('workspaces.support-accesses.')
        ->middleware('permission:manage_workspace')->group(function () {
            Route::get('/', 'index')->name('index');
            Route::put('/{access}', 'update')->name('update');
        });

    // Equipe : membres, invitations, roles, journal (phase 5 bis)
    Route::prefix('/workspaces/{workspace}')->name('workspaces.')->group(function () {
        Route::controller(\App\Http\Controllers\Api\MemberController::class)->prefix('members')->name('members.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_users')->name('index');
            Route::get('/{member}', 'show')->middleware('permission:view_users')->name('show');
            Route::middleware('permission:manage_users')->group(function () {
                Route::post('/', 'store')->name('store');
                Route::put('/{member}', 'update')->name('update');
                Route::delete('/{member}', 'destroy')->name('destroy');
            });
        });

        Route::controller(\App\Http\Controllers\Api\InvitationController::class)->prefix('invitations')->name('invitations.')
            ->middleware('permission:manage_users')->group(function () {
                Route::get('/', 'index')->name('index');
                Route::post('/', 'store')->name('store');
                Route::get('/{invitation}', 'show')->name('show');
                Route::delete('/{invitation}', 'destroy')->name('destroy');
                Route::post('/{invitation}/resend', 'resend')->name('resend');
            });

        Route::controller(\App\Http\Controllers\Api\RoleController::class)->group(function () {
            Route::get('/roles', 'index')->middleware('permission:view_roles,manage_users')->name('roles.index');
            Route::get('/roles/{role}', 'show')->middleware('permission:view_roles')->name('roles.show');
            Route::get('/permissions', 'permissions')->middleware('permission:view_roles')->name('permissions.index');
            Route::middleware('permission:manage_roles')->group(function () {
                Route::post('/roles', 'store')->name('roles.store');
                Route::put('/roles/{role}', 'update')->name('roles.update');
                Route::delete('/roles/{role}', 'destroy')->name('roles.destroy');
            });
        });

        Route::get('/activity', \App\Http\Controllers\Api\ActivityController::class)->middleware('permission:view_audit_logs')->name('activity');
    });

    // ========================================================================
    // REFERENTIELS (phase 1)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        // Devises et unites : listes communes, lisibles par tout membre (elles alimentent les formulaires)
        Route::controller(\App\Http\Controllers\Api\CurrencyController::class)->prefix('currencies')->name('currencies.')->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_currencies')->name('store');
            Route::put('/{currency}', 'update')->middleware('permission:manage_currencies')->name('update');
            Route::delete('/{currency}', 'destroy')->middleware('permission:manage_currencies')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\UnitController::class)->prefix('units')->name('units.')->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_units')->name('store');
            Route::put('/{unit}', 'update')->middleware('permission:manage_units')->name('update');
            Route::delete('/{unit}', 'destroy')->middleware('permission:manage_units')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\ExchangeRateController::class)->prefix('exchange-rates')->name('exchange-rates.')->group(function () {
            Route::middleware('permission:manage_exchange_rates,view_purchases,view_expenses')->group(function () {
                Route::get('/', 'index')->name('index');
                Route::get('/current', 'current')->name('current');
                Route::get('/suggest', 'suggest')->name('suggest');
                Route::get('/convert', 'convert')->name('convert');
            });
            Route::post('/', 'store')->middleware('permission:manage_exchange_rates')->name('store');
            Route::delete('/{exchangeRate}', 'destroy')->middleware('permission:manage_exchange_rates')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\ProductCategoryController::class)->prefix('categories')->name('categories.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_products')->name('index');
            Route::post('/', 'store')->middleware('permission:edit_products')->name('store');
            Route::put('/{category}', 'update')->middleware('permission:edit_products')->name('update');
            Route::delete('/{category}', 'destroy')->middleware('permission:edit_products')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\ExpenseCategoryController::class)->prefix('expense-categories')->name('expense-categories.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_expenses,manage_expense_categories')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_expense_categories')->name('store');
            Route::put('/{expenseCategory}', 'update')->middleware('permission:manage_expense_categories')->name('update');
            Route::delete('/{expenseCategory}', 'destroy')->middleware('permission:manage_expense_categories')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\SupplierController::class)->prefix('suppliers')->name('suppliers.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_suppliers')->name('index');
            Route::post('/', 'store')->middleware('permission:create_suppliers')->name('store');
            Route::get('/options', 'options')->middleware('permission:view_suppliers')->name('options');
            Route::get('/{supplier}', 'show')->middleware('permission:view_suppliers')->name('show');
            Route::put('/{supplier}', 'update')->middleware('permission:edit_suppliers')->name('update');
            Route::delete('/{supplier}', 'destroy')->middleware('permission:delete_suppliers')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\ProductController::class)->prefix('products')->name('products.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_products')->name('index');
            Route::post('/', 'store')->middleware('permission:create_products')->name('store');
            // Aussi pour qui achete ou vend sans tenir le catalogue
            Route::get('/options', 'options')->middleware('permission:view_products,create_purchases,edit_purchases,create_sales,edit_sales')->name('options');
            Route::get('/{product}', 'show')->middleware('permission:view_products')->name('show');
            Route::put('/{product}', 'update')->middleware('permission:edit_products')->name('update');
            Route::delete('/{product}', 'destroy')->middleware('permission:delete_products')->name('destroy');
            // Le resultat contient le taux de change : memes droits que les taux
            Route::post('/{product}/cost-preview', 'costPreview')
                ->middleware(['permission:view_products', 'permission:manage_exchange_rates,view_purchases,view_expenses'])->name('cost-preview');
        });
    });

    // ========================================================================
    // VOYAGES ET CHANGE (phase 2)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        // Pieces jointes : memes permissions que la fiche a laquelle elles appartiennent
        $documents = fn (string $type, string $plural) => Route::controller(\App\Http\Controllers\Api\DocumentController::class)
            ->prefix("{$plural}/{record}/documents")->name("{$plural}.documents.")
            ->group(function () use ($type, $plural) {
                Route::get('/', 'index')->middleware("permission:view_{$plural}")->defaults('type', $type)->name('index');
                Route::post('/', 'store')->middleware("permission:edit_{$plural}")->defaults('type', $type)->name('store');
                Route::get('/{document}/file', 'file')->middleware("permission:view_{$plural}")->defaults('type', $type)->name('file');
                Route::delete('/{document}', 'destroy')->middleware("permission:edit_{$plural}")->defaults('type', $type)->name('destroy');
            });

        $documents('trip', 'trips');
        $documents('purchase', 'purchases');
        $documents('expense', 'expenses');

        Route::controller(\App\Http\Controllers\Api\TripController::class)->prefix('trips')->name('trips.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_trips')->name('index');
            Route::post('/', 'store')->middleware('permission:create_trips')->name('store');
            Route::get('/options', 'options')->middleware('permission:view_trips')->name('options');
            Route::get('/{trip}', 'show')->middleware('permission:view_trips')->name('show');
            Route::get('/{trip}/summary', 'summary')->middleware('permission:view_trips')->name('summary');
            Route::put('/{trip}', 'update')->middleware('permission:edit_trips')->name('update');
            Route::put('/{trip}/status', 'updateStatus')->middleware('permission:edit_trips')->name('status');
            Route::delete('/{trip}', 'destroy')->middleware('permission:delete_trips')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\CurrencyExchangeController::class)->prefix('currency-exchanges')->name('currency-exchanges.')->group(function () {
            Route::middleware('permission:manage_exchange_rates,view_purchases,view_expenses')->group(function () {
                Route::get('/', 'index')->name('index');
                Route::get('/summary', 'summary')->name('summary');
                Route::get('/{currencyExchange}', 'show')->name('show');
            });
            Route::post('/', 'store')->middleware('permission:manage_exchange_rates')->name('store');
            Route::put('/{currencyExchange}', 'update')->middleware('permission:manage_exchange_rates')->name('update');
            Route::post('/{currencyExchange}/cancel', 'cancel')->middleware('permission:manage_exchange_rates')->name('cancel');
        });
    });

    // ========================================================================
    // STOCK (phase 6)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        Route::controller(\App\Http\Controllers\Api\InventoryController::class)->prefix('inventory')->name('inventory.')->group(function () {
            Route::middleware('permission:view_inventory')->group(function () {
                Route::get('/stock', 'stock')->name('stock');
                Route::get('/stock/{product}', 'show')->name('stock.show');
                Route::get('/batches', 'batches')->name('batches');
                Route::get('/movements', 'movements')->name('movements');
            });
            Route::get('/low-stock', 'lowStock')->middleware('permission:view_low_stock_alerts')->name('low-stock');
            Route::get('/valuation', 'valuation')->middleware(['permission:view_inventory', 'permission:manage_landed_costs'])->name('valuation');
        });

        Route::controller(\App\Http\Controllers\Api\StockAdjustmentController::class)->prefix('inventory/adjustments')->name('inventory.adjustments.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_inventory')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_stock_movements')->name('store');
            Route::get('/{adjustment}', 'show')->middleware('permission:view_inventory')->name('show');
        });

        Route::controller(\App\Http\Controllers\Api\StockTransferController::class)->prefix('inventory/transfers')->name('inventory.transfers.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_inventory')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_stock_movements')->name('store');
            Route::get('/{transfer}', 'show')->middleware('permission:view_inventory')->name('show');
            Route::put('/{transfer}/receive', 'receive')->middleware('permission:manage_stock_movements')->name('receive');
            Route::put('/{transfer}/cancel', 'cancel')->middleware('permission:manage_stock_movements')->name('cancel');
        });

        Route::controller(\App\Http\Controllers\Api\WarehouseController::class)->prefix('warehouses')->name('warehouses.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_inventory,receive_purchases')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_warehouses')->name('store');
            Route::put('/{warehouse}', 'update')->middleware('permission:manage_warehouses')->name('update');
            Route::delete('/{warehouse}', 'destroy')->middleware('permission:manage_warehouses')->name('destroy');
        });
    });

    // ========================================================================
    // ACHATS (phase 3)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        Route::controller(\App\Http\Controllers\Api\PaymentMethodController::class)->prefix('payment-methods')->name('payment-methods.')->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->middleware('permission:manage_purchase_payments')->name('store');
            Route::put('/{paymentMethod}', 'update')->middleware('permission:manage_purchase_payments')->name('update');
            Route::delete('/{paymentMethod}', 'destroy')->middleware('permission:manage_purchase_payments')->name('destroy');
        });

        Route::controller(\App\Http\Controllers\Api\PurchaseController::class)->group(function () {
            Route::get('/products/{product}/purchases', 'priceHistory')->middleware('permission:view_purchases')->name('products.purchases');

            Route::prefix('purchases')->name('purchases.')->group(function () {
                Route::get('/', 'index')->middleware('permission:view_purchases')->name('index');
                Route::post('/', 'store')->middleware('permission:create_purchases')->name('store');
                Route::get('/{purchase}', 'show')->middleware('permission:view_purchases')->name('show');
                Route::put('/{purchase}', 'update')->middleware('permission:edit_purchases')->name('update');
                Route::put('/{purchase}/status', 'updateStatus')->middleware('permission:edit_purchases,receive_purchases')->name('status');
                Route::delete('/{purchase}', 'destroy')->middleware('permission:delete_purchases')->name('destroy');
                Route::post('/{purchase}/payments', 'pay')->middleware('permission:manage_purchase_payments')->name('payments.store');
                Route::post('/{purchase}/payments/{payment}/cancel', 'cancelPayment')->middleware('permission:manage_purchase_payments')->name('payments.cancel');
            });
        });

        // Arrivee en stock
        Route::controller(\App\Http\Controllers\Api\PurchaseReceptionController::class)->prefix('purchases/{purchase}/receptions')->name('purchases.receptions.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_purchases')->name('index');
            Route::post('/', 'store')->middleware('permission:receive_purchases')->name('store');
            Route::post('/{reception}/cancel', 'cancel')->middleware('permission:edit_purchases')->name('cancel');
        });

        // Cout de revient (phase 5) : calcule a chaque ecriture, consulte ici
        Route::controller(\App\Http\Controllers\Api\LandedCostController::class)->middleware('permission:manage_landed_costs')->group(function () {
            Route::get('/purchases/{purchase}/landed-cost', 'purchase')->name('purchases.landed-cost');
            Route::get('/purchases/{purchase}/items/{item}/landed-costs', 'history')->name('purchases.items.landed-costs');
            Route::get('/trips/{trip}/landed-cost', 'trip')->name('trips.landed-cost');
        });

        // Depenses (phase 4) : seule une depense approuvee compte et se repartit
        Route::controller(\App\Http\Controllers\Api\ExpenseController::class)->prefix('expenses')->name('expenses.')->group(function () {
            Route::get('/', 'index')->middleware('permission:view_expenses')->name('index');
            Route::post('/', 'store')->middleware('permission:create_expenses')->name('store');
            Route::post('/allocation-preview', 'previewAllocation')->middleware('permission:allocate_expenses')->name('allocation-preview');
            Route::get('/{expense}', 'show')->middleware('permission:view_expenses')->name('show');
            Route::put('/{expense}', 'update')->middleware('permission:edit_expenses')->name('update');
            Route::delete('/{expense}', 'destroy')->middleware('permission:delete_expenses')->name('destroy');
            Route::put('/{expense}/allocation', 'allocate')->middleware('permission:allocate_expenses')->name('allocate');
            Route::put('/{expense}/approve', 'approve')->middleware('permission:approve_expenses')->name('approve');
            Route::put('/{expense}/reject', 'reject')->middleware('permission:approve_expenses')->name('reject');
            Route::put('/{expense}/cancel', 'cancel')->middleware('permission:approve_expenses')->name('cancel');
        });
    });

    // ========================================================================
    // CLIENTS ET VENTES (phase 7)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        Route::controller(\App\Http\Controllers\Api\CustomerController::class)->prefix('customers')->name('customers.')->group(function () {
            Route::middleware('permission:manage_customers,view_sales')->group(function () {
                Route::get('/', 'index')->name('index');
                Route::get('/options', 'options')->name('options');
                Route::get('/receivables', 'receivables')->name('receivables');
                Route::get('/{customer}', 'show')->name('show');
            });
            Route::middleware('permission:manage_customers')->group(function () {
                Route::post('/', 'store')->name('store');
                Route::put('/{customer}', 'update')->name('update');
                Route::delete('/{customer}', 'destroy')->name('destroy');
            });
        });

        Route::controller(\App\Http\Controllers\Api\SaleController::class)->group(function () {
            Route::get('/products/{product}/sales', 'ofProduct')->middleware('permission:view_sales')->name('products.sales');

            Route::prefix('sales')->name('sales.')->group(function () {
                Route::get('/', 'index')->middleware('permission:view_sales')->name('index');
                Route::post('/', 'store')->middleware('permission:create_sales')->name('store');
                Route::get('/hint', 'hint')->middleware('permission:create_sales,edit_sales')->name('hint');
                Route::get('/{sale}', 'show')->middleware('permission:view_sales')->name('show');
                Route::put('/{sale}', 'update')->middleware('permission:edit_sales')->name('update');
                Route::put('/{sale}/status', 'updateStatus')->middleware('permission:create_sales,edit_sales')->name('status');
                Route::delete('/{sale}', 'destroy')->middleware('permission:delete_sales')->name('destroy');
                Route::post('/{sale}/payments', 'pay')->middleware('permission:manage_sale_payments')->name('payments.store');
                Route::post('/{sale}/payments/{payment}/cancel', 'cancelPayment')->middleware('permission:manage_sale_payments')->name('payments.cancel');
            });
        });

        Route::controller(\App\Http\Controllers\Api\SaleReturnController::class)->middleware('permission:manage_returns')->prefix('sales/{sale}/returns')->name('sales.returns.')->group(function () {
            Route::post('/', 'store')->name('store');
            Route::post('/{return}/cancel', 'cancel')->name('cancel');
        });
    });

    // ========================================================================
    // FACTURES, AVOIRS, DEVIS ET BONS DE LIVRAISON (phase 8)
    // ========================================================================
    Route::prefix('/workspaces/{workspace}')->group(function () {
        Route::controller(\App\Http\Controllers\Api\InvoiceController::class)->group(function () {
            Route::middleware('permission:view_sales,manage_invoices')->group(function () {
                Route::get('/invoices', 'index')->name('invoices.index');
                Route::get('/invoices/{invoice}', 'show')->name('invoices.show');
                Route::get('/invoices/{invoice}/pdf', 'pdf')->name('invoices.pdf');
                Route::get('/sales/{sale}/documents/{kind}', 'document')->whereIn('kind', ['quote', 'delivery_note'])->name('sales.documents');
            });
            Route::middleware('permission:manage_invoices')->group(function () {
                Route::post('/invoices', 'store')->name('invoices.store');
                Route::post('/invoices/{invoice}/cancel', 'cancel')->name('invoices.cancel');
                Route::post('/invoices/{invoice}/send', 'send')->name('invoices.send');
            });
        });

        Route::controller(\App\Http\Controllers\Api\InvoiceSettingsController::class)->prefix('invoice-settings')->name('invoice-settings.')->group(function () {
            Route::middleware('permission:manage_workspace,manage_invoices')->group(function () {
                Route::get('/', 'show')->name('show');
                Route::get('/logo', 'logo')->name('logo');
            });
            Route::middleware('permission:manage_workspace')->group(function () {
                Route::put('/', 'update')->name('update');
                Route::post('/logo', 'storeLogo')->name('logo.store');
                Route::delete('/logo', 'destroyLogo')->name('logo.destroy');
            });
        });
    });

    // ========================================================================
    // MODULES A VENIR (phases 9 a 12)
    // ========================================================================

    // Profitability
    // Route::get('/workspaces/{workspace}/profitability/summary', \App\Http\Controllers\Api\ProfitabilityController::class.'@summary')->name('profitability.summary');
    // Route::get('/workspaces/{workspace}/profitability/trips', \App\Http\Controllers\Api\ProfitabilityController::class.'@trips')->name('profitability.trips');
    // Route::get('/workspaces/{workspace}/profitability/trips/{trip}', \App\Http\Controllers\Api\ProfitabilityController::class.'@trip')->name('profitability.trip');
    // Route::get('/workspaces/{workspace}/profitability/products', \App\Http\Controllers\Api\ProfitabilityController::class.'@products')->name('profitability.products');
    // Route::get('/workspaces/{workspace}/profitability/products/{product}', \App\Http\Controllers\Api\ProfitabilityController::class.'@product')->name('profitability.product');
    // Route::post('/workspaces/{workspace}/profitability/simulate-price', \App\Http\Controllers\Api\ProfitabilityController::class.'@simulatePrice')->name('profitability.simulate-price');
    // Route::get('/workspaces/{workspace}/profitability/trends', \App\Http\Controllers\Api\ProfitabilityController::class.'@trends')->name('profitability.trends');

    // AI & Voice Assistant
    // Route::post('/workspaces/{workspace}/ai/extract-purchase', \App\Http\Controllers\Api\AIController::class.'@extractPurchase')->name('ai.extract-purchase');
    // Route::post('/workspaces/{workspace}/ai/extract-expense', \App\Http\Controllers\Api\AIController::class.'@extractExpense')->name('ai.extract-expense');
    // Route::post('/workspaces/{workspace}/ai/extract-sale', \App\Http\Controllers\Api\AIController::class.'@extractSale')->name('ai.extract-sale');
    // Route::post('/workspaces/{workspace}/ai/analyze-profitability', \App\Http\Controllers\Api\AIController::class.'@analyzeProfitability')->name('ai.analyze-profitability');
    // Route::post('/workspaces/{workspace}/ai/chat', \App\Http\Controllers\Api\AIController::class.'@chat')->name('ai.chat');

    // Route::post('/workspaces/{workspace}/voice/process', \App\Http\Controllers\Api\VoiceController::class.'@process')->name('voice.process');
    // Route::get('/workspaces/{workspace}/voice/history', \App\Http\Controllers\Api\VoiceController::class.'@history')->name('voice.history');
    // Route::post('/workspaces/{workspace}/voice/interactions/{interaction}/retry', \App\Http\Controllers\Api\VoiceController::class.'@retry')->name('voice.retry');

    // OCR
    // Route::post('/workspaces/{workspace}/ocr/process', \App\Http\Controllers\Api\OCRController::class.'@process')->name('ocr.process');
    // Route::get('/workspaces/{workspace}/ocr/history', \App\Http\Controllers\Api\OCRController::class.'@history')->name('ocr.history');
    // Route::post('/workspaces/{workspace}/ocr/results/{result}/confirm', \App\Http\Controllers\Api\OCRController::class.'@confirm')->name('ocr.confirm');

    // Subscriptions (Commented - Phase 12)
    // Route::get('/workspaces/{workspace}/subscription', \App\Http\Controllers\Api\SubscriptionController::class.'@show')->name('subscription.show');
    // Route::get('/workspaces/{workspace}/subscription/usage', \App\Http\Controllers\Api\SubscriptionController::class.'@usage')->name('subscription.usage');
    // Route::get('/workspaces/{workspace}/plans', \App\Http\Controllers\Api\SubscriptionController::class.'@plans')->name('plans.index');
    // Route::post('/workspaces/{workspace}/subscription/upgrade', \App\Http\Controllers\Api\SubscriptionController::class.'@upgrade')->name('subscription.upgrade');
    // Route::post('/workspaces/{workspace}/subscription/downgrade', \App\Http\Controllers\Api\SubscriptionController::class.'@downgrade')->name('subscription.downgrade');
    // Route::post('/workspaces/{workspace}/subscription/cancel', \App\Http\Controllers\Api\SubscriptionController::class.'@cancel')->name('subscription.cancel');
    // Route::post('/workspaces/{workspace}/subscription/reactivate', \App\Http\Controllers\Api\SubscriptionController::class.'@reactivate')->name('subscription.reactivate');
    // Route::post('/workspaces/{workspace}/subscription/change-cycle', \App\Http\Controllers\Api\SubscriptionController::class.'@changeCycle')->name('subscription.change-cycle');

    // Payments (Commented - Phase 12)
    // Route::post('/workspaces/{workspace}/payments', \App\Http\Controllers\Api\PaymentController::class.'@store')->name('payments.store');
    // Route::get('/workspaces/{workspace}/payments', \App\Http\Controllers\Api\PaymentController::class.'@index')->name('payments.index');
    // Route::post('/workspaces/{workspace}/payments/{payment}/proof', \App\Http\Controllers\Api\PaymentController::class.'@uploadProof')->name('payments.upload-proof');
    // Route::delete('/workspaces/{workspace}/payments/{payment}/proof', \App\Http\Controllers\Api\PaymentController::class.'@deleteProof')->name('payments.delete-proof');

    // Reports (Commented - Phase 8)
    // Route::get('/workspaces/{workspace}/reports/dashboard', \App\Http\Controllers\Api\ReportController::class.'@dashboard')->name('reports.dashboard');
    // Route::get('/workspaces/{workspace}/reports/trips', \App\Http\Controllers\Api\ReportController::class.'@trips')->name('reports.trips');
    // Route::get('/workspaces/{workspace}/reports/purchases', \App\Http\Controllers\Api\ReportController::class.'@purchases')->name('reports.purchases');
    // Route::get('/workspaces/{workspace}/reports/sales', \App\Http\Controllers\Api\ReportController::class.'@sales')->name('reports.sales');
    // Route::get('/workspaces/{workspace}/reports/expenses', \App\Http\Controllers\Api\ReportController::class.'@expenses')->name('reports.expenses');
    // Route::get('/workspaces/{workspace}/reports/inventory', \App\Http\Controllers\Api\ReportController::class.'@inventory')->name('reports.inventory');
    // Route::get('/workspaces/{workspace}/reports/profitability', \App\Http\Controllers\Api\ReportController::class.'@profitability')->name('reports.profitability');
    // Route::get('/workspaces/{workspace}/reports/cash-flow', \App\Http\Controllers\Api\ReportController::class.'@cashFlow')->name('reports.cash-flow');
    // Route::get('/workspaces/{workspace}/reports/exchange-costs', \App\Http\Controllers\Api\ReportController::class.'@exchangeCosts')->name('reports.exchange-costs');
    // Route::post('/workspaces/{workspace}/reports/export', \App\Http\Controllers\Api\ReportController::class.'@export')->name('reports.export');

    // Settings (Commented - Phase 9)
    // Route::get('/workspaces/{workspace}/settings', \App\Http\Controllers\Api\SettingController::class.'@show')->name('settings.show');
    // Route::put('/workspaces/{workspace}/settings', \App\Http\Controllers\Api\SettingController::class.'@update')->name('settings.update');

    // User Settings
    Route::get('/user/settings', \App\Http\Controllers\Api\UserController::class.'@settings')->name('user.settings');
    Route::put('/user/settings', \App\Http\Controllers\Api\UserController::class.'@updateSettings')->name('user.settings.update');
    Route::put('/user/preferences', \App\Http\Controllers\Api\UserController::class.'@updatePreferences')->name('user.preferences.update');

});

/*
|--------------------------------------------------------------------------
| ADMIN ROUTES (Super Admin only) - Commented for Phase 3
|--------------------------------------------------------------------------
*/
// Route::middleware(['auth:sanctum', 'admin'])->prefix('admin')->name('admin.')->group(function () {
//     Route::get('/workspaces', \App\Http\Controllers\Api\Admin\WorkspaceController::class.'@index')->name('workspaces.index');
//     Route::get('/workspaces/{workspace}', \App\Http\Controllers\Api\Admin\WorkspaceController::class.'@show')->name('workspaces.show');
//     Route::put('/workspaces/{workspace}/suspend', \App\Http\Controllers\Api\Admin\WorkspaceController::class.'@suspend')->name('workspaces.suspend');
//     Route::get('/users', \App\Http\Controllers\Api\Admin\UserController::class.'@index')->name('users.index');
//     Route::get('/stats', \App\Http\Controllers\Api\Admin\StatsController::class.'@index')->name('stats');
//     Route::get('/ai-usage', \App\Http\Controllers\Api\Admin\AIUsageController::class.'@index')->name('ai-usage');
//     Route::get('/audit-logs', \App\Http\Controllers\Api\Admin\AuditLogController::class.'@index')->name('audit-logs');
// });