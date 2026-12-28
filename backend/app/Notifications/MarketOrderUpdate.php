<?php

namespace App\Notifications;

use App\Notifications\Concerns\RetriesDelivery;
use App\Notifications\Concerns\SpeaksForMarket;
use App\Support\PdfDocument;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Suivi d'une commande, ecrit a l'acheteur. N'importe qui peut saisir l'adresse d'un autre en commandant : rien
 * de ce que l'acheteur a ecrit n'est repris ici, pour que ces e-mails ne transportent pas de message.
 */
class MarketOrderUpdate extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery, SpeaksForMarket;

    /**
     * @param  'placed'|'confirmed'|'refused'|'ready'|'shipped'|'cancelled'|'expired'|'claim_reply'|'claim_closed'  $kind
     * @param  array<string, string|null>  $order  faits figes au moment de l'envoi
     */
    public function __construct(public readonly string $kind, public readonly array $order)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $values = [...$this->order, 'total' => preg_replace('/,00$/', '', PdfDocument::amount($this->order['total'])) . "\u{00A0}" . __('mail.summary.dinar')];
        $text = fn (string $line) => __("mail.market_order.{$line}", $values);

        $mail = $this->marketMail()->subject($text("{$this->kind}.subject"))->greeting(__('mail.invoice.greeting'))->line($text("{$this->kind}.intro"));

        if (in_array($this->kind, ['refused', 'cancelled'], true) && $this->order['reason']) {
            $mail->line($text('reason'));
        }
        if ($this->kind === 'placed') {
            $mail->line($text($this->order['fulfilment'] === 'pickup' ? 'pay_at_pickup' : 'pay_on_delivery'));
        }
        if ($this->kind === 'ready') {
            $mail->line($text('where'));
        }
        if ($this->kind === 'shipped' && $this->order['tracking']) {
            $mail->line($text($this->order['carrier'] ? 'parcel_with' : 'parcel'));
        }
        $mail->action($text('action'), $this->order['url'])->line($text('contact'))->line($text('ignore'));

        return $this->order['reply_to'] ? $mail->replyTo($this->order['reply_to'], $this->order['store']) : $mail;
    }
}
