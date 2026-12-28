<?php

namespace App\Billing;

use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;

/** Periode et montant d'une offre choisie par un espace, calcules par le serveur. */
final readonly class Quote
{
    public function __construct(
        /** Commence des la validation du paiement ; sinon a la suite de la periode deja payee. */
        public bool $immediate,
        public CarbonImmutable $startsAt,
        public CarbonImmutable $endsAt,
        /** Valeur de la periode achetee */
        public BigDecimal $price,
        /** Jours deja payes et non utilises, deduits */
        public BigDecimal $credit,
    ) {
    }

    public function amount(): BigDecimal
    {
        return $this->price->minus($this->credit);
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'immediate' => $this->immediate,
            'starts_at' => $this->startsAt,
            'ends_at' => $this->endsAt,
            'price' => (string) $this->price->toScale(6),
            'credit' => (string) $this->credit->toScale(6),
            'amount' => (string) $this->amount()->toScale(6),
        ];
    }
}
