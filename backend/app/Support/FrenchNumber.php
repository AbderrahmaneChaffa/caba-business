<?php

namespace App\Support;

/** Un nombre entier en toutes lettres : « vingt mille neuf cents ». */
final class FrenchNumber
{
    private const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];

    private const TENS = [2 => 'vingt', 3 => 'trente', 4 => 'quarante', 5 => 'cinquante', 6 => 'soixante', 7 => 'soixante', 8 => 'quatre-vingt', 9 => 'quatre-vingt'];

    public static function inWords(int $number): string
    {
        if ($number === 0) {
            return self::UNITS[0];
        }
        $words = [];

        foreach ([1_000_000_000 => 'milliard', 1_000_000 => 'million'] as $size => $name) {
            if ($count = intdiv($number, $size)) {
                $words[] = self::inWords($count) . " {$name}" . ($count > 1 ? 's' : '');
                $number %= $size;
            }
        }
        if ($thousands = intdiv($number, 1000)) {
            // « deux cent mille », « quatre-vingt mille » : sans « s » devant mille
            $words[] = $thousands === 1 ? 'mille' : self::underThousand($thousands, false) . ' mille';
            $number %= 1000;
        }
        if ($number) {
            $words[] = self::underThousand($number, true);
        }

        return implode(' ', $words);
    }

    private static function underThousand(int $number, bool $isLast): string
    {
        [$hundreds, $rest] = [intdiv($number, 100), $number % 100];
        $words = [];

        if ($hundreds) {
            $words[] = ($hundreds > 1 ? self::UNITS[$hundreds] . ' ' : '') . 'cent' . ($hundreds > 1 && !$rest && $isLast ? 's' : '');
        }
        if ($rest) {
            $words[] = self::underHundred($rest, $isLast);
        }

        return implode(' ', $words);
    }

    private static function underHundred(int $number, bool $isLast): string
    {
        if ($number < 20) {
            return self::UNITS[$number];
        }
        $ten = intdiv($number, 10);
        // 70 et 90 se comptent sur la dizaine precedente : soixante-dix, quatre-vingt-dix
        $unit = in_array($ten, [7, 9], true) ? $number % 10 + 10 : $number % 10;

        return match (true) {
            $unit === 0 => self::TENS[$ten] . ($ten === 8 && $isLast ? 's' : ''),
            $unit % 10 === 1 && $ten < 8 => self::TENS[$ten] . ' et ' . self::UNITS[$unit],
            default => self::TENS[$ten] . '-' . self::UNITS[$unit],
        };
    }
}
