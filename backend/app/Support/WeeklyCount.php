<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;

/** Lignes creees chaque semaine depuis douze semaines, les semaines vides comprises. */
final class WeeklyCount
{
    private const WEEKS = 12;

    /** @return array<string, int> lundi => nombre */
    public static function of(Builder $query): array
    {
        // Lundi, comme date_trunc : en arabe, la semaine de Carbon commence le samedi
        $first = CarbonImmutable::now()->startOfWeek(CarbonImmutable::MONDAY)->subWeeks(self::WEEKS - 1);
        $found = $query->where('created_at', '>=', $first)->selectRaw("date_trunc('week', created_at)::date as week, count(*) as total")->groupBy('week')->pluck('total', 'week');

        return collect(range(0, self::WEEKS - 1))->map(fn (int $week) => $first->addWeeks($week)->toDateString())
            ->mapWithKeys(fn (string $week) => [$week => (int) ($found[$week] ?? 0)])->all();
    }
}
