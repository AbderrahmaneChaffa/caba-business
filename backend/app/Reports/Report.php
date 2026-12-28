<?php

namespace App\Reports;

use App\Models\Role;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Str;

/**
 * Un rapport decrit ses lignes, la plus petite unite qu'il additionne. Le tableau par operation, celui par mois,
 * client ou produit, et le total viennent tous de ces memes lignes : ils ne peuvent pas se contredire, et chaque
 * total s'ouvre jusqu'aux operations qui le composent.
 *
 * Une ligne donne : operation_id, record_type et record_id (la fiche a ouvrir), date, les details et les mesures
 * du rapport, et pour chaque critere « x » les colonnes x_id et x (son nom).
 */
abstract class Report
{
    /** Debut d'un texte a traduire : la suite est une cle de lang/…/report.php. Aucune saisie ne contient ce signe. */
    protected const T = "\u{1F}";

    /** Rubrique de la page Rapports */
    public const SECTION = 'activity';
    /** Regroupements proposes, le premier par defaut ; aucun : seulement une ligne par operation */
    public const GROUPS = [];
    /** Faux pour une situation a ce jour */
    public const HAS_PERIOD = true;
    public const HAS_OPERATIONS = true;
    /** Vrai si les articles de chaque operation peuvent etre listes */
    public const HAS_LINES = false;
    /** Critere sans lequel le rapport n'a pas de sens */
    public const REQUIRES = null;

    public function __construct(protected readonly Role $role)
    {
    }

    abstract public static function isFor(Role $role): bool;

    /** Colonnes qui decrivent une operation. @return list<Column> */
    abstract protected function details(Criteria $criteria): array;

    /** Colonnes additionnees. @return list<Column> */
    abstract protected function measures(Criteria $criteria): array;

    abstract protected function lines(Criteria $criteria): Builder;

    /** Mesures dessinees, trois au plus. @return list<string> */
    abstract public function chart(Criteria $criteria): array;

    /** @return list<string> */
    public static function filters(): array
    {
        return array_values(array_diff(static::GROUPS, ['month']));
    }

    /** @return list<string> regroupements, puis detail */
    public static function groups(): array
    {
        return [...static::GROUPS, ...(static::HAS_OPERATIONS ? [Criteria::OPERATIONS] : []), ...(static::HAS_LINES ? [Criteria::LINES] : [])];
    }

    /** @return list<Column> */
    public function columns(Criteria $criteria): array
    {
        $first = $criteria->isDetailed()
            ? $this->details($criteria)
            : [Column::detail('label', $criteria->group === 'month' ? 'month' : 'text'), ...(static::HAS_OPERATIONS ? [Column::count()] : [])];

        return [...$first, ...$this->measures($criteria)];
    }

    public function table(Criteria $criteria): Builder
    {
        $query = DB::query()->fromSub($this->filtered($criteria), 'lines');

        if ($criteria->isDetailed()) {
            $query->select($keys = $this->keys($criteria))->groupBy($keys);
        } elseif ($criteria->group === 'month') {
            $query->selectRaw("to_char(date, 'YYYY-MM') as id, to_char(date, 'YYYY-MM') as label")->groupByRaw("to_char(date, 'YYYY-MM')");
        } else {
            $query->selectRaw("{$criteria->group}_id::text as id, min({$criteria->group}) as label")->groupBy("{$criteria->group}_id");
        }
        foreach ($this->columns($criteria) as $column) {
            $column->isMeasure() && $query->selectRaw("{$column->sql} as {$column->key}");
        }

        return DB::query()->fromSub($query, 'rows')->orderByRaw($this->order($criteria));
    }

    /** @return array<string, string|int|null> total de chaque mesure qui s'additionne */
    public function totals(Criteria $criteria): array
    {
        $columns = array_filter($this->columns($criteria), fn (Column $column) => $column->total !== null);

        if (!$columns) {
            return [];
        }
        $query = DB::query()->fromSub($this->filtered($criteria), 'lines');
        array_walk($columns, fn (Column $column) => $query->selectRaw("{$column->total} as {$column->key}"));

        return (array) $query->first();
    }

    /**
     * Ligne prete a afficher ou a exporter.
     *
     * @param  list<Column>  $columns
     * @return array{id: ?string, record: ?array{type: string, id: string}, filter: array<string, string>, values: array<string, string|int|null>}
     */
    public function present(object $row, array $columns, Criteria $criteria): array
    {
        $isRecord = $criteria->isDetailed();
        $values = [];

        foreach ($columns as $column) {
            $values[$column->key] = $column->type === 'text' ? self::translate($row->{$column->key}) : $row->{$column->key};
        }
        if (!$isRecord) {
            $values['label'] ??= __("report.none.{$criteria->group}");
        }

        return [
            'id' => $isRecord ? $row->line_id ?? $row->operation_id : $row->id,
            'record' => $isRecord && $row->record_id ? ['type' => $row->record_type, 'id' => $row->record_id] : null,
            // Ce qu'il faut ajouter a l'adresse pour voir ce que contient cette ligne
            'filter' => match (true) {
                !$isRecord => [$criteria->group => $row->id ?? 'none'],
                in_array($row->record_type, ['trip', 'product', 'customer', 'supplier'], true) => [$row->record_type => $row->record_id],
                default => [],
            },
            'values' => $values,
        ];
    }

    /** Nom d'un critere choisi ; null s'il n'existe pas dans cet espace. */
    public function nameOf(string $dimension, string $id): ?string
    {
        if ($id === 'none') {
            return __("report.none.{$dimension}");
        }
        $key = "report.{$dimension}.{$id}";

        if (Lang::has($key)) {
            return __($key);
        }
        $names = Str::isUuid($id) ? $this->names($dimension) : null;

        return self::translate($names?->where('id', $id)->first()?->name);
    }

    public function key(): string
    {
        return ReportCatalog::keyOf(static::class);
    }

    protected function names(string $dimension): ?Builder
    {
        return match ($dimension) {
            'product' => $this->own('products')->select(['id'])->selectRaw($this->productName() . ' as name'),
            'customer', 'supplier', 'trip', 'warehouse' => $this->own("{$dimension}s")->select(['id', 'name']),
            'category' => $this->own('product_categories')->select(['id', 'name']),
            'expense_category' => DB::table('expense_categories')->where(fn ($query) => $query->whereNull('workspace_id')->orWhere('workspace_id', CurrentWorkspace::id()))
                ->select(['id'])->selectRaw($this->shared('expense_categories', 'expense_category') . ' as name'),
            'method' => DB::table('payment_methods')->where(fn ($query) => $query->whereNull('workspace_id')->orWhere('workspace_id', CurrentWorkspace::id()))
                ->select(['id'])->selectRaw($this->shared('payment_methods', 'payment_method', 'name') . ' as name'),
            'currency' => DB::table('currencies')->where(fn ($query) => $query->whereNull('workspace_id')->orWhere('workspace_id', CurrentWorkspace::id()))
                ->select(['id', 'code as name']),
            default => null,
        };
    }

    /** Colonnes qui distinguent une ligne d'une autre quand rien n'est regroupe. @return list<string> */
    protected function keys(Criteria $criteria): array
    {
        $details = array_map(fn (Column $column) => $column->key, array_filter($this->details($criteria), fn (Column $column) => !$column->isMeasure()));

        return array_values(array_unique(['operation_id', 'record_type', 'record_id', ...($criteria->group === Criteria::LINES ? ['line_id'] : []), ...$details]));
    }

    protected function order(Criteria $criteria): string
    {
        $isDetailed = $criteria->isDetailed();
        $known = array_map(fn (Column $column) => $column->key, $this->columns($criteria));
        $asked = ltrim((string) $criteria->sort, '-');
        $main = $this->chart($criteria)[0] ?? $known[0];
        [$column, $direction] = match (true) {
            in_array($asked, $known, true) => [$asked, str_starts_with($criteria->sort, '-') ? 'desc' : 'asc'],
            $criteria->group === 'month' => ['id', 'asc'],
            $isDetailed => in_array('date', $known, true) ? ['date', 'desc'] : [$known[0], 'asc'],
            default => [$main, 'desc'],
        };
        $tie = match (true) {
            !$isDetailed => 'id',
            // Les operations d'une meme journee se suivent dans l'ordre de leurs numeros
            in_array('code', $known, true) => "code {$direction}, operation_id",
            default => 'operation_id',
        };

        return "{$column} {$direction} nulls last, {$tie}" . ($criteria->group === Criteria::LINES ? ', line_id' : '');
    }

    protected function seesCosts(): bool
    {
        return $this->role->hasPermissionTo('manage_landed_costs');
    }

    /** Lignes de l'espace, jamais celles d'un autre : les requetes directes n'ont pas de filtre automatique. */
    protected function own(string $table, ?string $alias = null): Builder
    {
        $name = $alias ?? $table;

        return DB::table($alias ? "{$table} as {$alias}" : $table)->where("{$name}.workspace_id", CurrentWorkspace::id());
    }

    /** Nom d'un produit dans la langue demandee. */
    protected function productName(): string
    {
        $column = ['ar' => 'name_ar', 'fr' => 'name_fr'][app()->getLocale()] ?? 'name';

        return "coalesce(nullif(products.{$column}, ''), products.name)";
    }

    /** Nom d'une reference : traduit si elle est commune a tous, tel quel si l'espace l'a ajoutee. */
    protected function shared(string $table, string $prefix, string $key = 'slug'): string
    {
        return "case when {$table}.workspace_id is null then '" . self::T . "{$prefix}.' || {$table}.{$key} else {$table}.name end";
    }

    protected function text(string $key): string
    {
        return "'" . self::T . $key . "'";
    }

    private function filtered(Criteria $criteria): Builder
    {
        $query = DB::query()->fromSub($this->lines($criteria), 'source');

        foreach ($criteria->filters as $dimension => $id) {
            $id === 'none' ? $query->whereNull("{$dimension}_id") : $query->whereRaw("{$dimension}_id::text = ?", [$id]);
        }

        return $query;
    }

    private static function translate(string|int|null $value): string|int|null
    {
        if (!is_string($value) || !str_starts_with($value, self::T)) {
            return $value;
        }
        $key = substr($value, strlen(self::T));

        return Lang::has("report.{$key}") ? __("report.{$key}") : Str::afterLast($key, '.');
    }
}
