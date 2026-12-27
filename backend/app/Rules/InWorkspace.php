<?php

namespace App\Rules;

use App\Support\CurrentWorkspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Unique;

/**
 * Regles de validation limitees a l'espace de travail courant : un identifiant d'un autre espace
 * est traite comme inexistant.
 */
final class InWorkspace
{
    /** @return list<mixed> */
    public static function owned(string $table, bool $softDeletes = false): array
    {
        $rule = Rule::exists($table, 'id')->where('workspace_id', CurrentWorkspace::id());

        return ['bail', 'uuid', $softDeletes ? $rule->withoutTrashed() : $rule];
    }

    /**
     * Ligne commune a tous les espaces, ou propre a celui-ci.
     *
     * @return list<mixed>
     */
    public static function shared(string $table): array
    {
        return ['bail', 'uuid', Rule::exists($table, 'id')->where(self::visible(...))];
    }

    public static function unique(string $table, string $column, ?string $ignoredId = null, bool $softDeletes = true): Unique
    {
        $rule = Rule::unique($table, $column)->where('workspace_id', CurrentWorkspace::id())->ignore($ignoredId);

        return $softDeletes ? $rule->withoutTrashed() : $rule;
    }

    /** Valeur unique parmi les lignes communes et celles de l'espace. */
    public static function uniqueAmongVisible(string $table, string $column, ?string $ignoredId = null): Unique
    {
        return Rule::unique($table, $column)->where(self::visible(...))->ignore($ignoredId);
    }

    private static function visible(Builder $query): void
    {
        $query->where(fn (Builder $query) => $query
            ->whereNull('workspace_id')
            ->orWhere('workspace_id', CurrentWorkspace::id()));
    }
}
