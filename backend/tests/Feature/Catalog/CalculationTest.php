<?php

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create();
});

function rate($test, string $code, string $rate, string $date, string $type = 'actual')
{
    return $test->company->post('exchange-rates', [
        'currency_id' => currency($code), 'rate_type' => $type, 'rate' => $rate, 'rate_date' => $date,
    ])->assertCreated();
}

function preview($test, string $product, array $data)
{
    return $test->company->post("products/{$product}/cost-preview", [
        'quantity' => '10', 'unit_id' => unit('ctn'), 'total' => '100', 'currency_id' => currency('EUR'), ...$data,
    ]);
}

test('10 cartons de 40 pieces pour 100 EUR : 400 pieces, 10 EUR le carton, 0,25 EUR la piece, 62,50 DZD a 250', function () {
    $product = boxedProduct($this->company);
    rate($this, 'EUR', '250', '2026-12-01');

    preview($this, $product, ['date' => '2026-12-27'])->assertOk()
        ->assertJsonPath('data.base_quantity', '400.000000')
        ->assertJsonPath('data.prices', ['total' => '100.000000', 'per_unit' => '10.000000', 'per_base_unit' => '0.250000'])
        ->assertJsonPath('data.base_currency', 'DZD')
        ->assertJsonPath('data.prices_in_base', ['total' => '25000.000000', 'per_unit' => '2500.000000', 'per_base_unit' => '62.500000'])
        ->assertJsonPath('data.rate.rate', '250.00000000')
        ->assertJsonPath('data.rate.rate_date', '2026-12-01');
});

test('sans taux connu a la date demandee, aucun montant en dinars n\'est invente', function () {
    $product = boxedProduct($this->company);
    rate($this, 'EUR', '250', '2026-12-10');

    preview($this, $product, ['date' => '2026-12-09'])->assertOk()
        ->assertJsonPath('data.prices.per_base_unit', '0.250000')
        ->assertJsonPath('data.prices_in_base', null)
        ->assertJsonPath('data.rate', null);
});

test('un achat en dinars n\'a besoin d\'aucun taux', function () {
    preview($this, boxedProduct($this->company), ['currency_id' => currency('DZD'), 'total' => '25000'])->assertOk()
        ->assertJsonPath('data.prices_in_base.per_base_unit', '62.500000');
});

test('un prix qui ne tombe pas juste est arrondi une seule fois, depuis le total exact', function () {
    $product = boxedProduct($this->company, ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '3']]]);
    rate($this, 'EUR', '250', '2026-12-01');

    // 100 / 3 = 33,333333 EUR ; 25 000 / 3 = 8 333,333333 DZD, et non 33,333333 x 250 = 8 333,333250
    preview($this, $product, ['quantity' => '1'])->assertOk()
        ->assertJsonPath('data.prices.per_base_unit', '33.333333')
        ->assertJsonPath('data.prices_in_base.per_base_unit', '8333.333333');
});

test('les quantites se convertissent selon le conditionnement du produit ou le rapport fixe des unites', function (string $base, array $packagings, string $quantity, string $symbol, string $expected) {
    $product = $this->company->post('products', [
        'name' => 'Produit', 'base_unit_id' => unit($base),
        'packagings' => array_map(fn ($p) => ['unit_id' => unit($p[0]), 'quantity' => $p[1]], $packagings),
    ])->assertCreated()->json('data.id');

    preview($this, $product, ['quantity' => $quantity, 'unit_id' => unit($symbol)])->assertOk()
        ->assertJsonPath('data.base_quantity', $expected);
})->with([
    'unite de base' => ['pcs', [], '7', 'pcs', '7.000000'],
    'douzaine : toujours 12' => ['pcs', [], '3', 'dz', '36.000000'],
    'demi-carton de 40' => ['pcs', [['ctn', '40']], '0.5', 'ctn', '20.000000'],
    'plusieurs conditionnements' => ['pcs', [['ctn', '40'], ['box', '10']], '2', 'box', '20.000000'],
    'grammes vers kilos' => ['kg', [], '500', 'g', '0.500000'],
    'kilos vers grammes' => ['g', [], '1.5', 'kg', '1500.000000'],
    'tonne vers grammes' => ['g', [], '1', 't', '1000000.000000'],
    'carton de 12,5 kg' => ['kg', [['ctn', '12.5']], '4', 'ctn', '50.000000'],
]);

test('un carton au contenu inconnu et une fraction de piece sont refuses', function () {
    $product = $this->company->post('products', ['name' => 'Sans carton'])->assertCreated()->json('data.id');
    preview($this, $product, [])->assertStatus(422)->assertJsonPath('error.code', 'PACKAGING_REQUIRED');

    $product = boxedProduct($this->company, ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '25']]]);
    preview($this, $product, ['quantity' => '0.3'])->assertStatus(422)->assertJsonPath('error.code', 'FRACTIONAL_QUANTITY');
    preview($this, $product, ['quantity' => '0'])->assertStatus(422)->assertJsonPath('errors.quantity', fn ($e) => count($e) === 1);
});

test('le taux applicable est le plus recent a la date demandee', function () {
    rate($this, 'EUR', '240', '2026-12-01');
    rate($this, 'EUR', '250', '2026-12-15');

    $at = fn (string $date) => $this->company->get("exchange-rates/convert?amount=100&from=" . currency('EUR') . '&to=' . currency('DZD') . "&date={$date}");

    $at('2026-12-14')->assertOk()->assertJsonPath('data.result', '24000.000000')->assertJsonPath('data.from_rate.rate_date', '2026-12-01');
    $at('2026-12-15')->assertOk()->assertJsonPath('data.result', '25000.000000');
    $at('2026-12-27')->assertOk()->assertJsonPath('data.result', '25000.000000');
    $at('2026-11-30')->assertStatus(422)->assertJsonPath('error.code', 'RATE_MISSING');
});

test('a date egale le taux reel prime sur le taux personnalise, puis sur l\'officiel ; le dernier saisi l\'emporte', function () {
    rate($this, 'EUR', '251', '2026-12-10', 'actual');
    rate($this, 'EUR', '252', '2026-12-10', 'actual');
    rate($this, 'EUR', '245', '2026-12-10', 'custom');
    rate($this, 'EUR', '240', '2026-12-10', 'official');

    $euro = collect($this->company->get('exchange-rates/current')->assertOk()->json('data'))->firstWhere('currency.code', 'EUR');

    expect($euro['rate']['rate'])->toBe('252.00000000')
        ->and($euro['official']['rate'])->toBe('240.00000000')
        ->and($euro['gap_percent'])->toBe('5.00'); // (252 - 240) / 240
});

test('conversion inverse et croisee', function () {
    rate($this, 'EUR', '250', '2026-12-01');
    rate($this, 'USD', '230', '2026-12-01');
    $convert = fn (string $amount, string $from, string $to) => $this->company
        ->get("exchange-rates/convert?amount={$amount}&from=" . currency($from) . '&to=' . currency($to))->assertOk()->json('data');

    expect($convert('25000', 'DZD', 'EUR')['result'])->toBe('100.000000');

    $cross = $convert('100', 'EUR', 'USD');
    expect($cross['result'])->toBe('108.695652')->and($cross['rate'])->toBe('1.08695652'); // 25 000 / 230

    expect($convert('12.5', 'EUR', 'EUR')['result'])->toBe('12.500000');
});

test('les grands montants et petits taux gardent toutes leurs decimales', function () {
    rate($this, 'CNY', '34.12345678', '2026-12-01');

    $result = $this->company->get('exchange-rates/convert?amount=987654321.123456&from=' . currency('CNY') . '&to=' . currency('DZD'))
        ->assertOk()->json('data.result');

    // 987654321,123456 x 34,12345678, calcule en decimal exact (un nombre flottant se tromperait des la 7e decimale)
    expect($result)->toBe(bcadd(bcmul('987654321.123456', '34.12345678', 14), '0.0000005', 6));
});
