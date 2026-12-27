<?php

namespace App\Providers;

use Illuminate\Foundation\Support\Providers\EventServiceProvider as ServiceProvider;

class EventServiceProvider extends ServiceProvider
{
    /**
     * The event to listener mappings for the application.
     *
     * @var array<class-string, array<int, class-string>>
     */
    protected $listen = [
        // Authentication events
        \Illuminate\Auth\Events\Registered::class => [
            \App\Listeners\SendEmailVerificationNotification::class,
        ],
        \Illuminate\Auth\Events\Login::class => [
            \App\Listeners\LogSuccessfulLogin::class,
        ],
        \Illuminate\Auth\Events\Logout::class => [
            \App\Listeners\LogSuccessfulLogout::class,
        ],
        \Illuminate\Auth\Events\Failed::class => [
            \App\Listeners\LogFailedLogin::class,
        ],
        \Illuminate\Auth\Events\PasswordReset::class => [
            \App\Listeners\LogPasswordReset::class,
        ],

        // Workspace events
        \App\Events\WorkspaceCreated::class => [
            \App\Listeners\CreateDefaultWorkspaceData::class,
            \App\Listeners\AssignOwnerRole::class,
        ],
        \App\Events\WorkspaceMemberAdded::class => [
            \App\Listeners\SendMemberInvitation::class,
        ],
        \App\Events\WorkspaceMemberRemoved::class => [
            \App\Listeners\RevokeMemberAccess::class,
        ],

        // Trip events
        \App\Events\TripCreated::class => [
            \App\Listeners\InitializeTripExchangeRates::class,
        ],
        \App\Events\TripCompleted::class => [
            \App\Listeners\GenerateTripProfitabilitySnapshot::class,
            \App\Listeners\SendTripCompletionNotification::class,
        ],

        // Purchase events
        \App\Events\PurchaseCreated::class => [
            \App\Listeners\UpdateSupplierPurchaseHistory::class,
            \App\Listeners\CreateInventoryBatches::class,
        ],
        \App\Events\PurchasePaid::class => [
            \App\Listeners\UpdatePurchasePaymentStatus::class,
        ],

        // Expense events
        \App\Events\ExpenseCreated::class => [
            \App\Listeners\CheckExpenseAllocation::class,
        ],
        \App\Events\ExpenseAllocated::class => [
            \App\Listeners\UpdatePurchaseLandedCosts::class,
        ],

        // Sale events
        \App\Events\SaleCreated::class => [
            \App\Listeners\DecrementInventoryStock::class,
            \App\Listeners\CalculateSaleCOGS::class,
            \App\Listeners\GenerateSaleInvoice::class,
        ],
        \App\Events\SalePaid::class => [
            \App\Listeners\UpdateCustomerBalance::class,
        ],

        // Inventory events
        \App\Events\StockAdjusted::class => [
            \App\Listeners\LogStockAdjustment::class,
        ],
        \App\Events\LowStockDetected::class => [
            \App\Listeners\SendLowStockAlert::class,
        ],

        // Subscription events
        \App\Events\SubscriptionCreated::class => [
            \App\Listeners\InitializeSubscriptionItems::class,
            \App\Listeners\SendSubscriptionWelcomeEmail::class,
        ],
        \App\Events\SubscriptionRenewed::class => [
            \App\Listeners\ResetMonthlyUsage::class,
            \App\Listeners\GenerateRenewalInvoice::class,
        ],
        \App\Events\SubscriptionExpired::class => [
            \App\Listeners\RevertToFreePlan::class,
            \App\Listeners\SendExpirationNotification::class,
        ],
        \App\Events\SubscriptionUpgraded::class => [
            \App\Listeners\ProcessUpgradeProration::class,
        ],

        // AI events
        \App\Events\AIExtractionCompleted::class => [
            \App\Listeners\LogAIUsage::class,
        ],
        \App\Events\VoiceInteractionProcessed::class => [
            \App\Listeners\LogVoiceInteraction::class,
        ],

        // OCR events
        \App\Events\OCRDocumentProcessed::class => [
            \App\Listeners\LogOCRUsage::class,
        ],
    ];

    /**
     * Les listeners sont declares dans $listen : la decouverte automatique les enregistrerait deux fois.
     */
    public function shouldDiscoverEvents(): bool
    {
        return false;
    }

    /**
     * Laravel ajoute son propre envoi d'e-mail de verification : il doublerait le notre.
     */
    protected function configureEmailVerification(): void
    {
    }
}