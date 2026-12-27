{{-- Largeur utile : 515 points. dompdf ne connait ni flex ni direction rtl : les colonnes sont inversees ici. --}}
@php
    [$start, $end] = $isRtl ? ['right', 'left'] : ['left', 'right'];
    $row = fn (array $cells) => implode('', $isRtl ? array_reverse($cells) : $cells);
    $seller = $content['seller'];
    $customer = $content['customer'];
    $hasPrices = $kind !== 'delivery_note';
    $isReturn = $kind === 'credit_note';
    $hasDiscounts = $hasPrices && !$isReturn && collect($content['lines'])->contains(fn ($line) => (float) $line['discount'] > 0);
    $isZero = fn ($value) => (float) ($value ?? 0) == 0.0;
    $day = fn (?string $date) => $date ? date('d/m/Y', strtotime($date)) : null;
    // « Etiquette : valeur », sur une ligne, si la valeur est remplie
    $detail = fn (string $key, ?string $value, float $width) => filled($value) ? '<div>' . $t($label($key) . ' : ' . $value, $width, 8) . '</div>' : '';
    $columns = match (true) {
        !$hasPrices => ['designation' => 365, 'quantity' => 150],
        $isReturn => ['designation' => 295, 'quantity' => 110, 'total' => 110],
        $hasDiscounts => ['designation' => 185, 'quantity' => 90, 'unit_price' => 85, 'discount' => 70, 'total' => 85],
        default => ['designation' => 230, 'quantity' => 100, 'unit_price' => 90, 'total' => 95],
    };
@endphp
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
    @page { margin: 40px 53px 50px; }
    body { font-family: 'DejaVu Sans'; font-size: 9pt; line-height: 1.35; color: #1f2937; text-align: {{ $start }}; }
    table { width: 515pt; border-collapse: collapse; }
    td, th { vertical-align: top; padding: 0; font-weight: normal; text-align: {{ $start }}; }
    .small { font-size: 8pt; color: #4b5563; }
    .strong { font-weight: bold; }
    .end { text-align: {{ $end }}; }
    .title { font-size: 19pt; font-weight: bold; color: #065f46; line-height: 1.1; }
    .number { font-size: 11pt; font-weight: bold; }
    .box { border: 0.75pt solid #d1d5db; border-radius: 4pt; padding: 8pt 10pt; }
    .lines { margin-top: 18pt; }
    .lines th { background: #065f46; color: #ffffff; font-size: 8pt; font-weight: bold; padding: 5pt 6pt; }
    .lines td { border-bottom: 0.5pt solid #e5e7eb; padding: 5pt 6pt; }
    .lines tr { page-break-inside: avoid; }
    .totals td { padding: 3pt 6pt; }
    .totals .grand td { border-top: 1pt solid #065f46; font-size: 11pt; font-weight: bold; padding-top: 5pt; }
    .keep { page-break-inside: avoid; }
    .stamp { position: fixed; top: 300pt; left: 0; width: 515pt; text-align: center; font-size: 60pt; font-weight: bold; color: #dc2626; opacity: 0.18; transform: rotate(-28deg); }
</style>
</head>
<body>
@if ($isCancelled)
    <div class="stamp">{!! $t($label("cancelled.{$kind}"), null, 60, true) !!}</div>
@endif

<table><tr>{!! $row([
    '<td style="width: 295pt">'
        . ($logo ? '<img src="' . $logo . '" style="max-width: 150pt; max-height: 60pt; margin-bottom: 6pt"><br>' : '')
        . '<div class="strong" style="font-size: 11pt">' . $t($seller['legal_name'], 280, 11, true) . '</div>'
        . '<div class="small">'
        . (filled($seller['activity']) ? '<div>' . $t($seller['activity'], 280, 8) . '</div>' : '')
        . (filled($seller['address']) ? '<div>' . $t($seller['address'], 280, 8) . '</div>' : '')
        . (filled($seller['city']) ? '<div>' . $t($seller['city'], 280, 8) . '</div>' : '')
        . $detail('phone', $seller['phone'], 280) . $detail('email', $seller['email'], 280)
        . $detail('registry', $seller['registry'], 280) . $detail('tax_id', $seller['tax_id'], 280)
        . $detail('stats_id', $seller['stats_id'], 280) . $detail('tax_article', $seller['tax_article'], 280)
        . '</div></td>',
    '<td style="width: 220pt" class="end">'
        . '<div class="title">' . $t($label("title.{$kind}"), 220, 19, true) . '</div>'
        . '<div class="number">' . $t($number) . '</div>'
        . '<div class="small" style="margin-top: 4pt">'
        . $detail('date', $day($date), 220)
        . $detail('due_date', $kind === 'invoice' ? $day($content['due_date'] ?? null) : null, 220)
        . $detail('sale', in_array($kind, ['invoice', 'credit_note'], true) ? $content['sale']['code'] : null, 220)
        . ($isReturn ? $detail('original', $content['original']['number'] . ' (' . $day($content['original']['date']) . ')', 220) : '')
        . '</div></td>',
]) !!}</tr></table>

@if ($customer)
    <table style="margin-top: 14pt"><tr>{!! $row([
        '<td style="width: 255pt"></td>',
        '<td style="width: 260pt"><div class="box">'
            . '<div class="small">' . $t($label('customer')) . '</div>'
            . '<div class="strong">' . $t($customer['name'], 235, 9, true) . '</div><div class="small">'
            . (filled($customer['address']) ? '<div>' . $t($customer['address'], 235, 8) . '</div>' : '')
            . (filled($customer['city']) ? '<div>' . $t($customer['city'], 235, 8) . '</div>' : '')
            . $detail('phone', $customer['phone'], 235) . $detail('tax_id', $customer['tax_id'], 235)
            . '</div></div></td>',
    ]) !!}</tr></table>
@endif

<table class="lines">
    <thead><tr>{!! $row(array_map(
        fn ($key, $width) => '<th style="width: ' . ($width - 12) . 'pt" class="' . ($key === 'designation' ? '' : 'end') . '">' . $t($label($key), $width - 12, 8, true) . '</th>',
        array_keys($columns), $columns,
    )) !!}</tr></thead>
    <tbody>
    @foreach ($content['lines'] as $line)
        @php
            $cells = ['<td>' . '<div>' . $t($line['name'] . ($line['variant'] ? " — {$line['variant']}" : ''), $columns['designation'] - 12) . '</div><div class="small">' . $t($line['code']) . '</div></td>'];
            $cells[] = '<td class="end"><div>' . $t($quantity($line['quantity']) . ' ' . $line['unit'], $columns['quantity'] - 12) . '</div>'
                . (filled($line['pieces'] ?? null) ? '<div class="small">' . $t($quantity($line['pieces']) . ' ' . $line['piece_unit'], $columns['quantity'] - 12, 8) . '</div>' : '') . '</td>';
            if (isset($columns['unit_price'])) {
                $cells[] = '<td class="end">' . $amount($line['unit_price']) . '</td>';
            }
            if ($hasDiscounts) {
                $cells[] = '<td class="end">' . ($isZero($line['discount']) ? '' : '-' . $amount($line['discount'])) . '</td>';
            }
            if ($hasPrices) {
                $cells[] = '<td class="end">' . $amount($line['total']) . '</td>';
            }
        @endphp
        <tr>{!! $row($cells) !!}</tr>
    @endforeach
    </tbody>
</table>

@if ($hasPrices)
    @php
        $total = fn (string $name, string $value, string $class = '') => '<tr class="' . $class . '">' . $row([
            '<td style="width: 128pt">' . $t($name, 128, 9) . '</td>', '<td style="width: 100pt" class="end">' . $value . '</td>',
        ]) . '</tr>';
        $extras = collect(['discount' => '-', 'shipping' => '', 'tax' => ''])->reject(fn ($sign, $key) => $isZero($content[$key] ?? null));
    @endphp
    <table class="keep" style="margin-top: 10pt"><tr>{!! $row([
        '<td style="width: 263pt">' . ($inWords ? '<div class="small" style="padding-' . $end . ': 20pt">' . $t($label("in_words.{$kind}", ['amount' => $inWords])) . '</div>' : '') . '</td>',
        '<td style="width: 252pt"><table class="totals" style="width: 252pt">'
            . ($extras->isNotEmpty() ? $total($label('subtotal'), $amount($content['subtotal'])) : '')
            . $extras->map(fn ($sign, $key) => $total($key === 'tax' && filled($content['tax_label'] ?? null) ? $content['tax_label'] : $label($key), $sign . $amount($content[$key])))->implode('')
            . $total($label('grand_total'), $amount($content['total']), 'grand')
            . ($kind === 'invoice' && !$isZero($content['returned']) ? $total($label('returned'), '-' . $amount($content['returned'])) : '')
            . ($kind === 'invoice' && !$isZero($content['paid']) ? $total($label('paid'), '-' . $amount($content['paid'])) : '')
            . ($kind === 'invoice' && !($isZero($content['paid']) && $isZero($content['returned'])) ? $total($label('balance'), $amount($content['balance']), 'strong') : '')
            . '</table></td>',
    ]) !!}</tr></table>
@else
    <table class="keep" style="margin-top: 40pt"><tr>{!! $row([
        '<td style="width: 257pt" class="small">' . $t($label('delivered_by')) . '</td>',
        '<td style="width: 258pt" class="small">' . $t($label('received_by')) . '</td>',
    ]) !!}</tr></table>
@endif

@if ($hasPrices && (filled($seller['bank_account']) || filled($content['footer'])))
    <div class="small keep" style="margin-top: 22pt">
        {!! $isReturn ? '' : $detail('bank_account', $seller['bank_account'], 515) !!}
        @if (filled($content['footer']))<div style="margin-top: 4pt">{!! $t($content['footer'], 515, 8) !!}</div>@endif
    </div>
@endif
@if ($kind === 'quote')
    <div class="small" style="margin-top: 10pt">{!! $t($label('quote_note'), 515, 8) !!}</div>
@endif
</body>
</html>
