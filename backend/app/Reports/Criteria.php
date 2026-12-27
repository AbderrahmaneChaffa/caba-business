<?php

namespace App\Reports;

/** Ce qui est demande a un rapport. */
final readonly class Criteria
{
    public const OPERATIONS = 'operation';
    public const LINES = 'line';

    /** @param  array<string, string>  $filters  critere => identifiant, ou « none » pour ce qui n'en a pas */
    public function __construct(
        public string $today,
        public string $from = self::START,
        public string $to = self::END,
        public string $group = self::OPERATIONS,
        public array $filters = [],
        public ?string $sort = null,
    ) {
    }

    /** « Depuis le debut », et sans fin */
    public const START = '2000-01-01';
    public const END = '2100-12-31';

    public function has(string ...$dimensions): bool
    {
        return in_array($this->group, $dimensions, true) || array_intersect($dimensions, array_keys($this->filters)) !== [];
    }

    /** Une ligne par operation, ou par article d'une operation. */
    public function isDetailed(): bool
    {
        return in_array($this->group, [self::OPERATIONS, self::LINES], true);
    }
}
