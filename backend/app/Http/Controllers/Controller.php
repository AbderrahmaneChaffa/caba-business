<?php

namespace App\Http\Controllers;

use App\Services\OnceOnly;
use Closure;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Foundation\Bus\DispatchesJobs;
use Illuminate\Foundation\Validation\ValidatesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller as BaseController;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

class Controller extends BaseController
{
    use AuthorizesRequests, DispatchesJobs, ValidatesRequests;

    /**
     * Format unique des erreurs de validation : « errors » (convention Laravel) et « error »,
     * commun a toutes les erreurs de l'API.
     *
     * @param  array<string, list<string>>  $errors
     */
    protected function validationError(array $errors): JsonResponse
    {
        return response()->json([
            'message' => 'The given data was invalid.',
            'errors' => $errors,
            'error' => [
                'code' => 'VALIDATION_ERROR',
                'message' => 'The given data was invalid.',
                'details' => $errors,
            ],
        ], 422);
    }

    /**
     * Saisie qui ne doit compter qu'une fois, meme envoyee deux fois. La validation fait partie de l'ecriture :
     * au second envoi, un code deja utilise n'est pas une erreur.
     *
     * @template T of Model
     *
     * @param  class-string<T>  $model
     * @param  Closure(): T  $write
     * @return T
     */
    protected function once(Request $request, string $model, Closure $write): Model
    {
        return app(OnceOnly::class)->run($request, $model, $write);
    }

    protected function perPage(Request $request): int
    {
        return min(100, max(1, $request->integer('per_page', 25)));
    }

    /**
     * Page d'une liste : ses lignes, et de quoi passer a la suivante.
     *
     * @param  callable(Model): array<string, mixed>  $format
     */
    protected function paged(LengthAwarePaginator $page, callable $format): JsonResponse
    {
        return response()->json([
            'data' => $page->getCollection()->map($format)->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /** Date du jour dans le fuseau de l'entreprise, pas celui du serveur. */
    protected function today(): string
    {
        return now(app('current_workspace')->timezone)->toDateString();
    }

    /**
     * Recherche d'un texte dans plusieurs colonnes, sans tenir compte des majuscules.
     *
     * @param  list<string>  $columns
     */
    protected function search(Builder $query, string $text, array $columns): void
    {
        $pattern = '%' . addcslashes($text, '%_\\') . '%';

        $query->where(function (Builder $query) use ($columns, $pattern) {
            foreach ($columns as $column) {
                $query->orWhere($column, 'ilike', $pattern);
            }
        });
    }

    /**
     * « name » croissant, « -name » decroissant. A egalite, l'ordre de saisie : les ventes d'une meme journee
     * se suivent. L'identifiant, tire au hasard, ne departage que deux lignes creees au meme instant.
     */
    protected function sort(Builder $query, string $sort): void
    {
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';

        $query->orderBy(ltrim($sort, '-'), $direction)->orderBy('created_at', $direction)->orderBy('id');
    }

    /**
     * Aligne les lignes filles (contacts, conditionnements, variantes) sur la liste recue :
     * mises a jour, ajouts et suppressions. Un identifiant etranger a la fiche est refuse.
     *
     * @param  list<array<string, mixed>>  $rows
     */
    protected function syncChildren(HasMany $relation, array $rows, string $field, string $key = 'id'): void
    {
        $existing = $relation->get()->keyBy($key);

        // Les suppressions d'abord : elles liberent les valeurs uniques
        $existing->except(array_filter(array_column($rows, $key)))->each->delete();

        foreach ($rows as $index => $row) {
            $child = isset($row[$key]) ? $existing->get($row[$key]) : null;

            if (!$child && $key === 'id' && isset($row['id'])) {
                throw ValidationException::withMessages(["{$field}.{$index}.id" => __('validation.exists', ['attribute' => 'id'])]);
            }

            ($child ?? $relation->make())->fill(Arr::except($row, 'id'))->save();
        }
    }
}
