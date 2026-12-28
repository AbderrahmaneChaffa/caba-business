<?php

namespace App\Notifications;

use App\Models\Workspace;
use App\Notifications\Concerns\RetriesDelivery;
use App\Support\PdfDocument;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Resume du matin, pour qui a demande a recevoir ses notifications par e-mail. */
class DailySummary extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    /** @param  list<array{type: string, data: array<string, mixed>}>  $notices */
    public function __construct(public readonly Workspace $workspace, public readonly array $notices)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $message = (new MailMessage)
            ->subject(__('mail.summary.subject', ['workspace' => $this->workspace->name]))
            ->greeting(__('mail.greeting', ['name' => $notifiable->name]))
            ->line(__('mail.summary.intro', ['workspace' => $this->workspace->name]));

        foreach ($this->notices as ['type' => $type, 'data' => $data]) {
            $message->line('• ' . $this->sentence($type, $data));
        }

        return $message
            ->action(__('mail.summary.action'), rtrim(config('app.frontend_url'), '/') . '/notifications')
            ->line(__('mail.summary.stop'));
    }

    /** @param  array<string, mixed>  $data */
    private function sentence(string $type, array $data): string
    {
        // Decision d'une personne, ou etape : une phrase pour chacune
        $case = $data['decision'] ?? $data['action'] ?? null;
        $type = $case ? "{$type}.{$case}" : $type;

        return __("mail.summary.{$type}", [
            ...array_filter($data, is_scalar(...)),
            'names' => implode(', ', $data['names'] ?? []) . (($data['count'] ?? 0) > count($data['names'] ?? []) ? '…' : ''),
            'amount' => isset($data['amount']) ? $this->money($data['amount'], $data['currency']) : '',
            'total' => isset($data['total']) ? $this->money($data['total'], 'DZD') : '',
        ]);
    }

    private function money(string $amount, string $currency): string
    {
        return preg_replace('/,00$/', '', PdfDocument::amount($amount)) . "\u{00A0}" . ($currency === 'DZD' ? __('mail.summary.dinar') : $currency);
    }
}
