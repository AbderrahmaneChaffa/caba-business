<?php

namespace App\Notifications;

use App\Models\Workspace;
use App\Notifications\Concerns\RetriesDelivery;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Vie de l'abonnement, ecrite au proprietaire : echeance proche, fin, paiement accepte ou refuse. */
class SubscriptionNotice extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    /**
     * @param  'trial_ending'|'trial_ended'|'ending'|'past_due'|'payment_approved'|'payment_rejected'  $kind
     * @param  array<string, mixed>  $details
     */
    public function __construct(public readonly Workspace $workspace, public readonly string $kind, public readonly array $details = [])
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $details = array_map(fn (mixed $value) => $value instanceof DateTimeInterface
            ? CarbonImmutable::instance($value)->setTimezone($this->workspace->timezone)->locale(app()->getLocale() === 'ar' ? 'ar_DZ' : app()->getLocale())->isoFormat('LL')
            : $value, $this->details);
        $text = fn (string $line) => __("mail.subscription.{$this->kind}.{$line}", ['workspace' => $this->workspace->name, 'days' => config('billing.grace_days'), ...$details]);

        return (new MailMessage)
            ->subject($text('subject'))
            ->greeting(__('mail.greeting', ['name' => $notifiable->name]))
            ->line($text('intro'))
            ->line($text('next'))
            ->action(__('mail.subscription.action'), rtrim(config('app.frontend_url'), '/') . '/subscriptions');
    }
}
