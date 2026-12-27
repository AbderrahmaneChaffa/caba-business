<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Role;
use App\Models\Workspace;
use App\Reports\Column;
use App\Reports\Criteria;
use App\Reports\Report;
use App\Reports\ReportCatalog;
use App\Services\ReportFile;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/** Rapports et exports. Lecture seule ; chaque rapport verifie en plus le droit de voir ce qu'il contient. */
class ReportController extends Controller
{
    /** Le resultat se calcule mois par mois */
    private const MONTHS = 60;

    public function __construct(private readonly ReportFile $files)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => array_values(array_map(fn (Report $report) => $this->about($report), ReportCatalog::for($this->role($request))))]);
    }

    public function show(Request $request, Workspace $workspace, string $report): JsonResponse
    {
        $report = ReportCatalog::find($report, $this->role($request));
        $criteria = $this->criteria($request, $report);
        $columns = $report->columns($criteria);
        // Les mois d'une periode se lisent d'un coup : le graphique a besoin de tous
        $page = $report->table($criteria)->paginate($criteria->group === 'month' ? 1200 : $this->perPage($request));

        return response()->json([
            'data' => array_map(fn (object $row) => $report->present($row, $columns, $criteria), $page->items()),
            'totals' => (object) $report->totals($criteria),
            'columns' => array_map(fn (Column $column) => [
                'key' => $column->key, 'type' => $column->type, 'label' => $this->files->heading($report, $column, $criteria),
                'is_measure' => $column->isMeasure(), 'opens' => $this->opens($column, $request),
            ], $columns),
            'report' => [
                ...$this->about($report),
                'group' => $criteria->group,
                'filters' => $this->files->filters($report, $criteria),
                'chart' => $report->chart($criteria),
                ...($report::HAS_PERIOD ? ['from' => $criteria->from, 'to' => $criteria->to] : []),
            ],
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function export(Request $request, Workspace $workspace, string $report): Response
    {
        ['format' => $format] = $request->validate(['format' => ['required', 'in:xlsx,pdf']]);
        $report = ReportCatalog::find($report, $this->role($request));
        $criteria = $this->criteria($request, $report);
        $rows = $report->table($criteria)->count();

        if ($rows > ($maximum = ReportFile::MAXIMUM[$format])) {
            throw new ApiException(422, 'REPORT_TOO_LONG', "This report has {$rows} rows; {$format} files hold {$maximum}.", ['rows' => $rows, 'maximum' => $maximum]);
        }
        $this->trace($request, $workspace, $report->key(), $format, ['from' => $criteria->from, 'to' => $criteria->to, 'group' => $criteria->group, ...$criteria->filters]);

        return $format === 'pdf' ? $this->files->pdf($report, $criteria, $workspace) : $this->files->workbook([[$report, $criteria]], $workspace, __("report.name.{$report->key()}"));
    }

    /** Toutes les donnees que ce role peut lire, dans un seul classeur. */
    public function exportAll(Request $request, Workspace $workspace): Response
    {
        $sheets = [];

        foreach (ReportCatalog::for($this->role($request)) as $report) {
            if ($report::REQUIRES) {
                continue;
            }
            $groups = [$report::HAS_OPERATIONS ? Criteria::OPERATIONS : $report::GROUPS[0], ...($report::HAS_LINES ? [Criteria::LINES] : [])];

            foreach ($groups as $group) {
                $sheets[] = [$report, new Criteria($this->today(), ...($report::HAS_OPERATIONS ? [] : $this->lastMonths()), group: $group)];
            }
        }
        foreach ($sheets as [$report, $criteria]) {
            if ($report->table($criteria)->count() > ReportFile::MAXIMUM['xlsx']) {
                throw new ApiException(422, 'REPORT_TOO_LONG', 'Too much data for one file: export each report over a shorter period.');
            }
        }
        $this->trace($request, $workspace, 'all', 'xlsx');

        return $this->files->workbook($sheets, $workspace, __('report.name.all'));
    }

    private function criteria(Request $request, Report $report): Criteria
    {
        $asked = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'group' => ['nullable', Rule::in($report::groups())],
            'sort' => ['nullable', 'string', 'max:50'],
            ...array_fill_keys($report::filters(), ['nullable', 'string', 'max:50']),
            ...($report::REQUIRES ? [$report::REQUIRES => ['required', 'uuid']] : []),
        ]);
        $filters = array_filter(array_intersect_key($asked, array_flip($report::filters())), fn (?string $id) => $id !== null);

        foreach ($filters as $dimension => $id) {
            // Une fiche d'un autre espace n'existe pas
            $report->nameOf($dimension, $id) ?? abort(404);
        }
        [$from, $to] = [$asked['from'] ?? null, $asked['to'] ?? null];

        if ($report::HAS_PERIOD) {
            $to ??= $this->today();
            $from ??= CarbonImmutable::parse($to)->startOfMonth()->subMonths(11)->toDateString();
        }
        if (!$report::HAS_OPERATIONS && CarbonImmutable::parse($from)->addMonths(self::MONTHS)->toDateString() < $to) {
            throw ValidationException::withMessages(['from' => __('validation.period_too_long', ['years' => intdiv(self::MONTHS, 12)])]);
        }

        return new Criteria(
            today: $this->today(),
            from: $report::HAS_PERIOD ? $from : Criteria::START,
            to: $report::HAS_PERIOD ? $to : Criteria::END,
            group: $asked['group'] ?? $report::groups()[0],
            filters: $filters,
            sort: $asked['sort'] ?? null,
        );
    }

    /** @return array<string, mixed> */
    private function about(Report $report): array
    {
        $key = $report->key();

        return [
            'key' => $key,
            'section' => $report::SECTION,
            'name' => __("report.name.{$key}"),
            'description' => __("report.about.{$key}"),
            'groups' => array_map(fn (string $group) => ['key' => $group, 'label' => __("report.group.{$group}")], $report::groups()),
            'has_period' => $report::HAS_PERIOD,
            'requires' => $report::REQUIRES,
        ];
    }

    /** Le rapport de detail d'une colonne, si la personne peut le lire. */
    private function opens(Column $column, Request $request): ?string
    {
        return $column->opens && array_key_exists($column->opens, ReportCatalog::for($this->role($request))) ? $column->opens : null;
    }

    /** @return array{from: string, to: string} */
    private function lastMonths(): array
    {
        return ['from' => CarbonImmutable::parse($this->today())->startOfMonth()->subMonths(self::MONTHS - 1)->toDateString(), 'to' => $this->today()];
    }

    /**
     * Un fichier quitte l'application : le journal de l'espace dit qui l'a demande.
     *
     * @param  array<string, string>  $criteria
     */
    private function trace(Request $request, Workspace $workspace, string $report, string $format, array $criteria = []): void
    {
        AuditLog::create([
            'workspace_id' => $workspace->id, 'user_id' => $request->user()->id, 'event' => 'exported', 'auditable_type' => 'workspace', 'auditable_id' => $workspace->id,
            'new_values' => ['report' => $report, 'format' => $format, 'criteria' => $criteria],
            'ip_address' => $request->ip(), 'user_agent' => Str::limit((string) $request->userAgent(), 180) ?: null,
        ]);
    }

    private function role(Request $request): Role
    {
        return $request->user()->currentWorkspaceMembership->role;
    }
}
