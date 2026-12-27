<?php

namespace App\Notifications;

use App\Models\Invoice;
use App\Notifications\Concerns\RetriesDelivery;
use App\Services\InvoicePdf;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Facture ou avoir envoye au client, PDF joint. La reponse du client va a l'entreprise, pas a la plateforme. */
class InvoiceSent extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    public function __construct(public readonly Invoice $invoice)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $seller = $this->invoice->content['seller'];
        $values = ['number' => $this->invoice->number, 'company' => $seller['legal_name']];
        $mail = (new MailMessage)
            ->subject(__("mail.{$this->invoice->kind}.subject", $values))
            ->greeting(__('mail.invoice.greeting'))
            ->line(__("mail.{$this->invoice->kind}.intro", $values))
            ->line(__('mail.invoice.reply', $values))
            ->attachData(app(InvoicePdf::class)->ofInvoice($this->invoice), "{$this->invoice->number}.pdf", ['mime' => 'application/pdf']);

        return filled($seller['email']) ? $mail->replyTo($seller['email'], $seller['legal_name']) : $mail;
    }
}
