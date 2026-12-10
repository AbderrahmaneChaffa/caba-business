<?php

namespace App\Providers;

use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Gate;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The model to policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        // Workspace policies
        \App\Models\Workspace::class => \App\Policies\WorkspacePolicy::class,
        \App\Models\WorkspaceMember::class => \App\Policies\WorkspaceMemberPolicy::class,
        \App\Models\Invitation::class => \App\Policies\InvitationPolicy::class,

        // Trip policies
        \App\Models\Trips\Trip::class => \App\Policies\TripPolicy::class,

        // Supplier policies
        \App\Models\Suppliers\Supplier::class => \App\Policies\SupplierPolicy::class,

        // Product policies
        \App\Models\Products\Product::class => \App\Policies\ProductPolicy::class,

        // Purchase policies
        \App\Models\Purchases\Purchase::class => \App\Policies\PurchasePolicy::class,

        // Expense policies
        \App\Models\Expenses\Expense::class => \App\Policies\ExpensePolicy::class,

        // Inventory policies
        \App\Models\Inventory\InventoryBatch::class => \App\Policies\InventoryPolicy::class,

        // Customer policies
        \App\Models\Customers\Customer::class => \App\Policies\CustomerPolicy::class,

        // Sale policies
        \App\Models\Sales\Sale::class => \App\Policies\SalePolicy::class,

        // Subscription policies
        \App\Models\Subscriptions\Subscription::class => \App\Policies\SubscriptionPolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        $this->registerPolicies();

        // Define global gates
        Gate::define('manage-workspace', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'workspace.manage');
        });

        Gate::define('manage-members', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'members.manage');
        });

        Gate::define('manage-subscription', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'subscription.manage');
        });

        Gate::define('view-financial-reports', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'reports.financial');
        });

        Gate::define('use-ai', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'ai.use');
        });

        Gate::define('use-ocr', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'ocr.use');
        });

        Gate::define('use-voice', function ($user, $workspace) {
            return $user->hasWorkspacePermission($workspace, 'voice.use');
        });
    }
}