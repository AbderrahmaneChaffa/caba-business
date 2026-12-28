<?php

namespace App\Billing;

use App\Models\SystemSetting;
use Illuminate\Support\Arr;

/** Virement ou versement sur le compte de la plateforme, dont les coordonnees viennent de l'administration. */
class BankTransfer implements PaymentProvider
{
    public function key(): string
    {
        return 'bank_transfer';
    }

    public function instructions(): ?array
    {
        $settings = SystemSetting::current();

        return $settings['transfer_account'] === null ? null : [
            'holder' => $settings['transfer_holder'],
            'bank' => $settings['transfer_bank'],
            'account' => $settings['transfer_account'],
            'note' => $settings['transfer_note'],
        ];
    }

    public function needsProof(): bool
    {
        return true;
    }
}
