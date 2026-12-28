<?php

namespace App\Market;

use Normalizer;

/** Texte sans accents, voyelles arabes ni majuscules : la meme regle que la recherche de l'interface. */
final class SearchText
{
    private const ARABIC_FORMS = ['ى' => 'ي', 'ة' => 'ه', 'ٱ' => 'ا', 'ـ' => ''];

    public static function of(?string ...$parts): string
    {
        $text = preg_replace('/\p{M}/u', '', Normalizer::normalize(implode(' ', array_filter($parts)), Normalizer::FORM_D) ?: '');

        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', mb_strtolower(strtr($text, self::ARABIC_FORMS))));
    }

    /** @return list<string> mots cherches, les plus longs d'abord : ils ecartent le plus de lignes */
    public static function words(string $search): array
    {
        $words = array_slice(array_unique(array_filter(explode(' ', self::of($search)))), 0, 8);
        usort($words, fn (string $a, string $b) => mb_strlen($b) <=> mb_strlen($a));

        return $words;
    }
}
