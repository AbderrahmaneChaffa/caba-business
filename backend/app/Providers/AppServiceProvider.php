<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\URL;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bind the current workspace ID to the container
        $this->app->bind('current_workspace_id', function () {
            return config('workspace.id');
        });

        // Register repository bindings
        $this->registerRepositories();

        $this->app->bind(\App\Billing\PaymentProvider::class, \App\Billing\BankTransfer::class);

        $this->app->bind(\App\AI\LanguageModel::class, fn () => new \App\AI\OpenAiCompatibleModel(
            config('ai.providers.' . config('ai.provider')) ?? throw new \LogicException('Unknown AI provider: ' . config('ai.provider')),
            config('ai.timeout'),
            config('ai.retries'),
            config('ai.deadline'),
        ));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Configure default string length for migrations
        Schema::defaultStringLength(191);

        // Force HTTPS in production
        if ($this->app->environment('production')) {
            URL::forceScheme('https');
        }

        // Configure model morph map for polymorphic relationships
        Relation::morphMap([
            'user' => \App\Models\User::class,
            'workspace' => \App\Models\Workspace::class,
            'trip' => \App\Models\Trip::class,
            'currency_exchange' => \App\Models\CurrencyExchange::class,
            'supplier' => \App\Models\Supplier::class,
            'product' => \App\Models\Product::class,
            'purchase' => \App\Models\Purchase::class,
            'expense' => \App\Models\Expense::class,
            'customer' => \App\Models\Customer::class,
            'sale' => \App\Models\Sale::class,
            'invoice' => \App\Models\Invoice::class,
        ]);

        // Register model observers
        $this->registerObservers();

        // Preuve de vie lue par le healthcheck Docker du service queue-worker
        Queue::looping(function (): void {
            touch('/tmp/queue-heartbeat');
        });
    }

    /**
     * Register repository bindings.
     */
    protected function registerRepositories(): void
    {
        // Repository bindings will be added here as modules are implemented
    }

    /**
     * Register model observers.
     */
    protected function registerObservers(): void
    {
        // Observers will be added as models are created
    }
}