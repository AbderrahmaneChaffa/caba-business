<?php

namespace App\Notifications;

use App\Models\Workspace;
use App\Notifications\Concerns\RetriesDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Nouvelles commandes, ecrites aux membres qui les traitent. Aucune donnee de l'acheteur ne voyage par e-mail. */
class MarketOrdersWaiting extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    /** @param  list<string>  $numbers */
    public function __construct(public readonly Workspace $workspace, public readonly array $numbers)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $values = ['workspace' => $this->workspace->name, 'numbers' => implode(', ', $this->numbers), 'count' => count($this->numbers)];

        return (new MailMessage)
            ->subject(trans_choice('mail.market_waiting.subject', count($this->numbers), $values))
            ->greeting(__('mail.greeting', ['name' => $notifiable->name]))
            ->line(trans_choice('mail.market_waiting.intro', count($this->numbers), $values))
            ->line(__('mail.market_waiting.next'))
            ->action(__('mail.market_waiting.action'), rtrim(config('app.frontend_url'), '/') . '/store/orders')
            ->line(__('mail.market_waiting.stop'));
    }
}
