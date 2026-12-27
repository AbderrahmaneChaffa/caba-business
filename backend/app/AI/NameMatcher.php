<?php

namespace App\AI;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

/**
 * Retrouve une fiche a partir d'un nom dit ou ecrit de travers. Le rapprochement se fait ici, pas chez le
 * fournisseur d'IA : la liste des clients, fournisseurs et produits ne quitte jamais l'application.
 */
class NameMatcher
{
    /** Une seule fiche nettement devant est retenue ; sinon elles sont proposees, et la personne choisit. */
    private const SURE = 0.6;
    private const LEAD = 0.1;
    private const POSSIBLE = 0.45;
    private const CANDIDATES = 5;
    private const MOST = 10000;

    private const IGNORED = ['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'en', 'chez', 'the', 'of', 'and', 'من', 'عند'];

    /**
     * @param  list<string>  $names  colonnes ou chercher, la premiere servant a l'affichage
     * @param  bool  $within  le nom est cite parmi d'autres mots : « montres classiques dorees » designe la variante « Doree »
     * @return array{heard: ?string, match: ?array{id: string, name: string}, candidates: list<array{id: string, name: string}>}
     */
    public function find(Builder $query, ?string $heard, array $names, ?string $code = 'code', bool $within = false): array
    {
        $empty = ['heard' => $heard, 'match' => null, 'candidates' => []];

        if (!$heard || !$spoken = $this->words($heard)) {
            return $empty;
        }
        $scored = $query->toBase()->limit(self::MOST)->get(array_filter(['id', ...$names, $code]))
            ->map(fn (object $row) => ['id' => $row->id, 'name' => $row->{$names[0]}, 'score' => max(
                $code && Str::lower($row->{$code}) === Str::lower(trim($heard)) ? 1.0 : 0.0,
                ...array_map(fn (string $column) => $this->score($spoken, $this->words((string) $row->{$column}), $within), $names),
            )])
            ->where('score', '>=', self::POSSIBLE)->sortByDesc('score')->values();

        if ($scored->isEmpty()) {
            return $empty;
        }
        $plain = fn (array $row) => ['id' => $row['id'], 'name' => $row['name']];
        $isSure = $scored[0]['score'] >= self::SURE && $scored[0]['score'] - ($scored[1]['score'] ?? 0) >= self::LEAD;

        return [
            'heard' => $heard,
            'match' => $isSure ? $plain($scored[0]) : null,
            'candidates' => $isSure ? [] : $scored->take(self::CANDIDATES)->map($plain)->all(),
        ];
    }

    /**
     * Surtout ce qui a ete dit et se retrouve dans la fiche, un peu l'inverse : « montres » designe
     * « Montre classique » s'il n'y en a pas d'autre.
     *
     * @param  list<string>  $spoken
     * @param  list<string>  $written
     */
    private function score(array $spoken, array $written, bool $within): float
    {
        if (!$written) {
            return 0.0;
        }
        $quoted = $this->coverage($written, $spoken);

        return $within ? $quoted : 0.7 * $this->coverage($spoken, $written) + 0.3 * $quoted;
    }

    /**
     * Part des mots de la premiere liste presents dans la seconde, un mot long pesant plus.
     *
     * @param  list<string>  $words
     * @param  list<string>  $among
     */
    private function coverage(array $words, array $among): float
    {
        $found = $total = 0;
        foreach ($words as $word) {
            $total += strlen($word);
            $found += strlen($word) * max(array_map(fn (string $other) => $this->likeness($word, $other), $among));
        }

        return $found / $total;
    }

    private function likeness(string $one, string $other): float
    {
        $longest = max(strlen($one), strlen($other));

        if ($one === $other) {
            return 1.0;
        }
        if ($longest < 4 || $longest > 60) {
            return 0.0;
        }
        $ratio = 1 - levenshtein($one, $other) / $longest;

        return $ratio >= 0.7 ? $ratio : 0.0;
    }

    /**
     * Mots sans accents, ponctuation, article arabe ni marque du pluriel, une lettre par octet.
     *
     * @return list<string>
     */
    private function words(string $text): array
    {
        $text = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', Str::lower($text)) ?? '';
        $text = strtr($text, ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ى' => 'ي', 'ة' => 'ه']);
        // Les lettres arabes gardent leur alphabet, les autres perdent leurs accents
        $text = preg_replace_callback('/[^\p{Arabic}]+/u', fn (array $part) => Str::ascii($part[0]), $text) ?? '';
        $words = preg_split('/[^\p{L}\p{N}]+/u', $text, flags: PREG_SPLIT_NO_EMPTY) ?: [];

        return array_values(array_filter(array_map(function (string $word) {
            if (in_array($word, self::IGNORED, true)) {
                return '';
            }
            $word = preg_replace('/^(ال)(?=\p{Arabic}{3})/u', '', $word) ?? $word;
            // « ساعات » et « ساعة », « montres » et « montre »
            $word = preg_replace('/(?<=\p{Arabic}{3})(ات|ه)$|(?<=[a-z]{3})[sx]$/u', '', $word) ?? $word;

            return mb_convert_encoding($word, 'ISO-8859-6', 'UTF-8');
        }, $words), fn (string $word) => $word !== ''));
    }
}
