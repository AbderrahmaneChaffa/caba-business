<?php

use App\Services\PriceCalculator;

test('le prix suit la marge visee, puis monte jusqu\'a l\'arrondi', function (string $cost, string $margin, string $rounding, string $exact, string $price) {
    $computed = PriceCalculator::exact($cost, $margin);

    expect((string) $computed)->toBe($exact)
        ->and((string) PriceCalculator::round($computed, $rounding))->toBe($price);
})->with([
    'piece, exemple des specifications' => ['365.625', '30', 'nearest_50', '522.321429', '550.000000'],
    'paquet de 10' => ['3656.25', '30', 'nearest_50', '5223.214286', '5250.000000'],
    'carton de 40' => ['14625', '30', 'nearest_50', '20892.857143', '20900.000000'],
    'a la dizaine' => ['365.625', '30', 'nearest_10', '522.321429', '530.000000'],
    'a la centaine' => ['365.625', '30', 'nearest_100', '522.321429', '600.000000'],
    'au centime' => ['365.625', '30', 'none', '522.321429', '522.330000'],
    'deja rond : rien ne monte' => ['100', '50', 'nearest_50', '200.000000', '200.000000'],
    'un millionieme de trop suffit a monter' => ['100.000001', '50', 'nearest_50', '200.000002', '250.000000'],
    'marge decimale' => ['80', '33.33', 'none', '119.994001', '120.000000'],
]);
