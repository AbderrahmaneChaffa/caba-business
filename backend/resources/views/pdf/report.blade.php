{{-- dompdf ne connait pas la direction rtl : les colonnes sont inversees ici. --}}
@php
    [$start, $end] = $isRtl ? ['right', 'left'] : ['left', 'right'];
    $row = fn (array $cells) => implode('', $isRtl ? array_reverse($cells) : $cells);
    $padding = 4;
    $value = fn ($column, $value, $width, $isBold = false) => match (true) {
        $value === null || $value === '' => '',
        $column->type === 'text' => $t((string) $value, $width, $size, $isBold),
        $column->type === 'date' => date('d/m/Y', strtotime($value)),
        $column->type === 'month' => implode('/', array_reverse(explode('-', $value))),
        $column->type === 'money' => $amount((string) $value),
        $column->type === 'percent' => $quantity((string) round((float) $value, 1)) . ' %',
        default => $quantity((string) $value),
    };
    $cell = fn ($tag, $index, $content) => "<{$tag} class=\"" . ($columns[$index]->type === 'text' || $index === 0 ? '' : 'end') . '" style="width: ' . ($widths[$index] - 2 * $padding) . "pt\">{$content}</{$tag}>";
@endphp
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
    @page { margin: 34pt 36pt 44pt; }
    body { font-family: 'DejaVu Sans'; font-size: {{ $size }}pt; line-height: 1.3; color: #1f2937; text-align: {{ $start }}; }
    h1 { font-size: 15pt; color: #065f46; margin: 2pt 0 4pt; }
    .facts { font-size: 8pt; color: #4b5563; margin-bottom: 12pt; }
    table { width: {{ $width }}pt; border-collapse: collapse; }
    td, th { vertical-align: top; padding: 3.5pt {{ $padding }}pt; font-weight: normal; text-align: {{ $start }}; }
    th { background: #065f46; color: #ffffff; font-weight: bold; }
    td { border-bottom: 0.5pt solid #e5e7eb; }
    tr { page-break-inside: avoid; }
    .end { text-align: {{ $end }}; }
    .total td { border-top: 1pt solid #065f46; border-bottom: 0; font-weight: bold; }
</style>
</head>
<body>
<div>{!! $t($workspace) !!}</div>
<h1>{!! $t($name, null, 15, true) !!}</h1>
<div class="facts">
    @foreach ($facts as $fact)
        <div>{!! $t($fact, null, 8) !!}</div>
    @endforeach
</div>
<table>
    <thead><tr>{!! $row(array_map(fn ($index) => $cell('th', $index, $t($headings[$index], $widths[$index] - 2 * $padding, $size, true)), array_keys($columns))) !!}</tr></thead>
    <tbody>
    @foreach ($rows as $values)
        <tr>{!! $row(array_map(fn ($index) => $cell('td', $index, $value($columns[$index], $values[$columns[$index]->key], $widths[$index] - 2 * $padding)), array_keys($columns))) !!}</tr>
    @endforeach
    @if ($totals)
        <tr class="total">{!! $row(array_map(fn ($index) => $cell('td', $index, $index === 0 ? $t(__('report.total'), null, $size, true) : $value($columns[$index], $totals[$columns[$index]->key] ?? null, $widths[$index] - 2 * $padding, true)), array_keys($columns))) !!}</tr>
    @endif
    </tbody>
</table>
</body>
</html>
