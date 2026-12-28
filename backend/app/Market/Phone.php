<?php

namespace App\Market;

use Closure;

/** Une meme ligne s'ecrit 0550 12 34 56, +213 550 12 34 56 ou 00213550123456 : la cle est la meme. */
final class Phone
{
    public const RULE = ['string', 'max:30', 'regex:/^[0-9 +().-]+$/'];

    /** @return list<mixed> numero complet, algerien ou international */
    public static function rules(): array
    {
        return [...self::RULE, fn (string $attribute, mixed $value, Closure $fail) => self::isValid((string) $value) ?: $fail(__('validation.phone_incomplete'))];
    }

    /** Meme calcul en SQL, sur une colonne ecrite librement. */
    public static function sql(string $column): string
    {
        return "right(regexp_replace(regexp_replace(coalesce({$column}, ''), '[^0-9]', '', 'g'), '^((00)?213)?0?', ''), 9)";
    }

    public static function key(string $phone): string
    {
        return substr(preg_replace('/^((00)?213)?0?/', '', preg_replace('/\D/', '', $phone)), -9);
    }

    /** Un fixe algerien a huit chiffres apres le zero, un mobile neuf. */
    public static function isValid(string $phone): bool
    {
        return strlen(self::key($phone)) >= 8;
    }
}
