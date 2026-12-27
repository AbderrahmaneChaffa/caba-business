<?php

namespace App\Reports;

/** Colonne d'un rapport : detail d'une operation, ou mesure additionnee sur plusieurs. */
final readonly class Column
{
    private function __construct(
        public string $key,
        /** text, date, month, days, count, money (dinars), number, rate ou percent */
        public string $type,
        /** Expression SQL sur les lignes du rapport ; null pour un detail */
        public ?string $sql = null,
        /** Expression du total ; null quand additionner n'a pas de sens (pieces de produits differents) */
        public ?string $total = null,
        /** Rapport qui detaille ce montant */
        public ?string $opens = null,
    ) {
    }

    public static function text(string $key): self
    {
        return new self($key, 'text');
    }

    public static function detail(string $key, string $type): self
    {
        return new self($key, $type);
    }

    public static function money(string $key, ?string $opens = null): self
    {
        return new self($key, 'money', $sql = "sum({$key})::numeric(24, 6)", $sql, $opens);
    }

    /** Montant qui se deduit des autres colonnes, par exemple « revenue - cost ». */
    public static function difference(string $key, string $expression, ?string $opens = null): self
    {
        return new self($key, 'money', $sql = "sum({$expression})::numeric(24, 6)", $sql, $opens);
    }

    /** Nombre de pieces, avec leur unite. A ne demander que si chaque ligne ne porte que sur un produit. */
    public static function quantity(string $key = 'quantity'): self
    {
        return new self($key, 'number', "sum({$key})::numeric(24, 6)");
    }

    public static function unit(): self
    {
        return new self('unit', 'text', 'min(unit)');
    }

    public static function percent(string $key, string $part, string $whole): self
    {
        return new self($key, 'percent', $sql = "round(sum({$part}) * 100 / nullif(sum({$whole}), 0), 6)", $sql);
    }

    /** Moyenne exacte : un total divise par un autre, jamais une moyenne de moyennes. */
    public static function average(string $key, string $type, string $sum, string $by): self
    {
        return new self($key, $type, "round(sum({$sum}) / nullif(sum({$by}), 0), 8)");
    }

    public static function count(): self
    {
        return new self('operations', 'count', $sql = 'count(distinct operation_id)', $sql);
    }

    public static function custom(string $key, string $type, string $sql, ?string $total = null): self
    {
        return new self($key, $type, $sql, $total);
    }

    public function isMeasure(): bool
    {
        return $this->sql !== null;
    }
}
