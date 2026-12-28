<?php

namespace App\Billing;

/**
 * Facon de payer un abonnement. Le virement est la seule en service ; la carte CIB ou Edahabia
 * s'ajoutera en implementant cette interface, sans toucher au calcul des periodes ni des montants.
 */
interface PaymentProvider
{
    /** Garde avec chaque paiement (payment_proofs.provider). */
    public function key(): string;

    /** Ce que le commercant doit savoir pour payer, ou null si rien n'est encore renseigne. @return array<string, string|null>|null */
    public function instructions(): ?array;

    /** Le paiement se prouve-t-il par un fichier que l'administration verifie ? */
    public function needsProof(): bool;
}
