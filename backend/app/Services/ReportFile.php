<?php

namespace App\Services;

use App\Models\Workspace;
use App\Reports\Column;
use App\Reports\Criteria;
use App\Reports\Report;
use App\Support\PdfDocument;
use DateTimeImmutable;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Str;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Cell\DateTimeCell;
use OpenSpout\Common\Entity\Cell\EmptyCell;
use OpenSpout\Common\Entity\Cell\NumericCell;
use OpenSpout\Common\Entity\Cell\StringCell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\AutoFilter;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Properties;
use OpenSpout\Writer\XLSX\Writer;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Un rapport en Excel ou en PDF : memes colonnes, memes lignes et memes totaux qu'a l'ecran. */
class ReportFile
{
    /** Au-dela, un PDF devient illisible et un classeur trop long a preparer pendant que la personne attend */
    public const MAXIMUM = ['pdf' => 500, 'xlsx' => 20_000];

    /** Largeur d'une colonne : en caracteres dans Excel, en points dans un PDF */
    private const WIDTHS = [
        'text' => [24, 78], 'date' => [12, 50], 'month' => [12, 54], 'days' => [10, 36], 'count' => [10, 48], 'money' => [18, 72], 'number' => [16, 58], 'rate' => [14, 54], 'percent' => [12, 44],
    ];
    private const FORMATS = [
        'date' => 'dd/mm/yyyy', 'month' => 'mm/yyyy', 'days' => '0', 'count' => '#,##0', 'money' => '#,##0.00', 'number' => 'General', 'rate' => '#,##0.0000', 'percent' => '0.0%',
    ];

    /** Titre d'une colonne. Dans un fichier, les montants disent qu'ils sont en dinars. */
    public function heading(Report $report, Column $column, Criteria $criteria, bool $isFile = false): string
    {
        $own = "report.own.{$report->key()}.{$column->key}";
        $label = match (true) {
            $column->key === 'label' => __("report.group.{$criteria->group}"),
            Lang::has($own) => __($own),
            default => __("report.column.{$column->key}"),
        };

        return $isFile && $column->type === 'money' ? __('report.in_dinars', ['name' => $label]) : $label;
    }

    /** @return list<array{key: string, label: string, value: string, name: string}> */
    public function filters(Report $report, Criteria $criteria): array
    {
        return array_map(fn (string $dimension, string $id) => [
            'key' => $dimension, 'label' => __("report.group.{$dimension}"), 'value' => $id, 'name' => (string) $report->nameOf($dimension, $id),
        ], array_keys($criteria->filters), $criteria->filters);
    }

    public function pdf(Report $report, Criteria $criteria, Workspace $workspace): Response
    {
        $columns = $report->columns($criteria);
        $rows = $report->table($criteria)->get()->map(fn (object $row) => $report->present($row, $columns, $criteria)['values']);
        $name = __("report.name.{$report->key()}");
        $width = array_sum(array_map(fn (Column $column) => self::WIDTHS[$column->type][1], $columns));
        $isLandscape = $width > 523;
        $available = $isLandscape ? 770 : 523;

        $content = PdfDocument::render('pdf.report', [
            'workspace' => $workspace->name, 'name' => $name, 'facts' => $this->facts($report, $criteria), 'columns' => $columns, 'rows' => $rows,
            'totals' => $report->totals($criteria), 'headings' => array_map(fn (Column $column) => $this->heading($report, $column, $criteria, isFile: true), $columns),
            'width' => $available, 'widths' => array_map(fn (Column $column) => floor(self::WIDTHS[$column->type][1] * $available / $width), $columns),
            'size' => count($columns) > 9 ? 6.5 : 8,
        ], app()->getLocale(), $name, $isLandscape);

        return response($content, 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => "attachment; filename=\"{$report->key()}.pdf\""]);
    }

    /** @param  list<array{Report, Criteria}>  $sheets */
    public function workbook(array $sheets, Workspace $workspace, string $title): BinaryFileResponse
    {
        $options = new Options();
        $options->DEFAULT_COLUMN_WIDTH = 14;
        $options->setProperties(new Properties(title: $title, application: 'Caba Business', creator: $workspace->name, lastModifiedBy: $workspace->name));
        $writer = new Writer($options);
        $writer->openToFile($path = tempnam(sys_get_temp_dir(), 'rapport'));

        foreach ($sheets as $index => [$report, $criteria]) {
            $sheet = $index === 0 ? $writer->getCurrentSheet() : $writer->addNewSheetAndMakeItCurrent();
            $columns = $report->columns($criteria);
            $sheet->setName($this->sheetName($report, $criteria));
            $sheet->setSheetView((new SheetView())->setFreezeRow(2)->setRightToLeft(app()->getLocale() === 'ar'));
            array_walk($columns, fn (Column $column, int $position) => $sheet->setColumnWidth(self::WIDTHS[$column->type][0], $position + 1));

            $writer->addRow(new Row(array_map(fn (Column $column) => new StringCell($this->heading($report, $column, $criteria, isFile: true), null), $columns), self::bold(isHeading: true)));
            $styles = array_map(fn (Column $column) => (new Style())->setFormat(self::FORMATS[$column->type] ?? '@'), $columns);
            $count = 0;

            foreach ($report->table($criteria)->cursor() as $row) {
                $values = $report->present($row, $columns, $criteria)['values'];
                $writer->addRow(new Row(array_map(fn (Column $column, Style $style) => self::cell($column, $values[$column->key], $style), $columns, $styles)));
                $count++;
            }
            if ($count) {
                $sheet->setAutoFilter(new AutoFilter(0, 1, count($columns) - 1, $count + 1));
                $this->addTotals($writer, $report, $criteria, $columns);
            }
        }
        $writer->addNewSheetAndMakeItCurrent()->setName(__('report.information'))->setColumnWidth(60, 1);
        $facts = [$title, $workspace->name, ...(count($sheets) === 1 ? $this->facts(...$sheets[0]) : [$this->printedOn()]), __('report.rounding')];
        array_walk($facts, fn (string $fact, int $index) => $writer->addRow(new Row([new StringCell($fact, null)], $index === 0 ? self::bold() : null)));
        $writer->close();

        $name = count($sheets) === 1 ? $sheets[0][0]->key() : 'caba-business';

        return response()->download($path, "{$name}.xlsx", ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend();
    }

    /** @param  list<Column>  $columns */
    private function addTotals(Writer $writer, Report $report, Criteria $criteria, array $columns): void
    {
        $totals = $report->totals($criteria);

        if (!$totals) {
            return;
        }
        $cells = array_map(fn (Column $column, int $index) => match (true) {
            $index === 0 => new StringCell(__('report.total'), null),
            isset($totals[$column->key]) => self::cell($column, $totals[$column->key], (new Style())->setFormat(self::FORMATS[$column->type])),
            default => new EmptyCell(null, null),
        }, $columns, array_keys($columns));
        $writer->addRow(new Row($cells, self::bold()));
    }

    /** Le texte reste du texte : « =1+1 » saisi comme nom de client ne devient jamais une formule. */
    private static function cell(Column $column, string|int|null $value, Style $style): Cell
    {
        return match (true) {
            $value === null || $value === '' => new EmptyCell(null, $style),
            $column->type === 'text' => new StringCell((string) $value, $style),
            $column->type === 'date' => new DateTimeCell(new DateTimeImmutable($value), $style),
            $column->type === 'month' => new DateTimeCell(new DateTimeImmutable("{$value}-01"), $style),
            // Excel ne connait que des nombres a virgule flottante : la conversion a lieu ici, apres tous les calculs
            $column->type === 'percent' => new NumericCell((float) $value / 100, $style),
            default => new NumericCell((float) $value, $style),
        };
    }

    private static function bold(bool $isHeading = false): Style
    {
        $style = (new Style())->setFontBold();

        return $isHeading ? $style->setShouldWrapText()->setBackgroundColor('D1FAE5')->setCellVerticalAlignment('center') : $style;
    }

    /** Periode, criteres et date, sous le titre. @return list<string> */
    private function facts(Report $report, Criteria $criteria): array
    {
        $day = fn (string $date) => (new DateTimeImmutable($date))->format('d/m/Y');

        return [
            match (true) {
                !$report::HAS_PERIOD => __('report.on_day', ['date' => $day($criteria->today)]),
                $criteria->from === Criteria::START => __('report.until', ['to' => $day(min($criteria->to, $criteria->today))]),
                default => __('report.period', ['from' => $day($criteria->from), 'to' => $day($criteria->to)]),
            },
            ...array_map(fn (array $filter) => "{$filter['label']} : {$filter['name']}", $this->filters($report, $criteria)),
            $this->printedOn(),
        ];
    }

    private function printedOn(): string
    {
        return __('report.printed_on', ['date' => now(app('current_workspace')->timezone)->format('d/m/Y H:i')]);
    }

    /** Excel : 31 caracteres au plus, sans signe reserve. */
    private function sheetName(Report $report, Criteria $criteria): string
    {
        $name = __("report.name.{$report->key()}") . ($criteria->group === Criteria::LINES ? ' - ' . __('report.articles') : '');

        return Str::limit(preg_replace('/[\\\\\/?*:\[\]]/', ' ', $name), 28, '…');
    }
}
