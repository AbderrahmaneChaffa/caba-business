<?php

namespace App\Providers;

use App\Demo\DemoGuard;
use App\Market\StoreService;
use App\Models\Plan;
use App\Models\Store;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Services\PlatformHealth;
use App\Support\DatabaseGuard;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Database\Events\ConnectionEstablished;
use Illuminate\Database\Events\TransactionRolledBack;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Aucun espace tant que ResolveTenant n'en a pas etabli un
        $this->app->bind('current_workspace_id', fn () => null);

        $this->app->singleton(DatabaseGuard::class);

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

        $this->guardDatabase();

        // Tout site en ligne, production ou non, ne parle qu'en HTTPS
        if (!DemoGuard::allows()) {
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
            PlatformHealth::beat('queue');
        });
    }

    /** Chaque connexion a PostgreSQL connait l'espace en cours, avant sa premiere requete. */
    private function guardDatabase(): void
    {
        $guard = $this->app->make(DatabaseGuard::class);

        Event::listen(ConnectionEstablished::class, fn (ConnectionEstablished $event) => $guard->watch($event->connection));
        Event::listen(TransactionRolledBack::class, fn (TransactionRolledBack $event) => $guard->forget($event->connection));
        // Ouvertes par un autre fournisseur de services, avant celui-ci
        array_map($guard->watch(...), DB::getConnections());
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
        // Une boutique en ligne suit l'etat de son espace et de son offre
        $refresh = fn (?string $workspace) => $workspace && $this->app->make(StoreService::class)->refresh($workspace);
        Workspace::saved(fn (Workspace $workspace) => $refresh($workspace->id));
        Workspace::deleted(fn (Workspace $workspace) => $refresh($workspace->id));
        Subscription::saved(fn (Subscription $subscription) => $refresh($subscription->workspace_id));
        Plan::updated(fn (Plan $plan) => $plan->wasChanged('features')
            && Store::withoutGlobalScope('workspace')->pluck('workspace_id')->each($refresh));
    }
}