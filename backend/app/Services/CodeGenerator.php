<?php

namespace App\Services;

use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletingScope;
use Illuminate\Support\Facades\DB;

/**
 * Codes lisibles et consecutifs (SUP-0001, SUP-0002…), propres a chaque espace.
 * A appeler dans une transaction : l'espace reste verrouille jusqu'a l'enregistrement.
 */
class CodeGenerator
{
    /**
     * @param  class-string<Model>  $model
     */
    public function next(string $model, string $prefix): string
    {
        Workspace::whereKey(CurrentWorkspace::id())->lockForUpdate()->first();

        // Les fiches supprimees comptent : un code deja imprime ne designe jamais une autre fiche
        $last = $model::query()->withoutGlobalScope(SoftDeletingScope::class)
            ->where('code', '~', "^{$prefix}-[0-9]{1,9}$")
            ->max(DB::raw("substring(code from '[0-9]+$')::int"));

        return sprintf('%s-%04d', $prefix, (int) $last + 1);
    }
}
