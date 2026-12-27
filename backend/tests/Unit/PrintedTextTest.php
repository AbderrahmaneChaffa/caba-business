<?php

use App\Support\FrenchNumber;
use App\Support\PdfText;
use Dompdf\Dompdf;

test('un montant s\'ecrit en toutes lettres selon l\'usage', function (int $number, string $words) {
    expect(FrenchNumber::inWords($number))->toBe($words);
})->with([
    [0, 'zéro'], [1, 'un'], [16, 'seize'], [17, 'dix-sept'], [21, 'vingt et un'], [22, 'vingt-deux'], [61, 'soixante et un'],
    [70, 'soixante-dix'], [71, 'soixante et onze'], [79, 'soixante-dix-neuf'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'],
    [90, 'quatre-vingt-dix'], [91, 'quatre-vingt-onze'], [99, 'quatre-vingt-dix-neuf'],
    [100, 'cent'], [101, 'cent un'], [200, 'deux cents'], [201, 'deux cent un'], [380, 'trois cent quatre-vingts'],
    [1000, 'mille'], [1100, 'mille cent'], [2000, 'deux mille'], [20900, 'vingt mille neuf cents'],
    [80000, 'quatre-vingt mille'], [200000, 'deux cent mille'], [200200, 'deux cent mille deux cents'],
    [1000000, 'un million'], [80000000, 'quatre-vingts millions'], [1250300, 'un million deux cent cinquante mille trois cents'],
    [2000000001, 'deux milliards un'],
]);

test('l\'arabe est lie et ecrit dans l\'ordre du dessin, les nombres restent lisibles', function () {
    $metrics = (new Dompdf())->getFontMetrics();
    $arabic = new PdfText(true, $metrics);
    $french = new PdfText(false, $metrics);

    // Formes liees : beh initiale, alef finale, beh isolee, lues de droite a gauche
    expect($arabic->html('باب'))->toBe("\u{FE8F}\u{FE8E}\u{FE91}")
        ->and($arabic->html('FAC-2026-0001'))->toBe('FAC-2026-0001')
        ->and($arabic->html('الهاتف 0550 12 34 56'))->toContain('0550 12 34 56')
        ->and($arabic->html('السجل: 16/00-1234567 B 25'))->toContain('16/00-1234567 B 25')
        ->and($arabic->html('Samir (Alger)'))->toBe('Samir (Alger)')
        ->and($arabic->html('الزبون: Samir (Alger)'))->toStartWith('Samir (Alger)')
        ->and($arabic->html('باب (Samir (Alger))'))->toStartWith('(Samir (Alger))')
        ->and($arabic->html('باب (DA)'))->toStartWith('(DA)')
        ->and($arabic->html('عبد الله'))->not->toContain("\u{FDF2}")
        ->and($french->html('Client <b> & fils'))->toBe('Client &lt;b&gt; &amp; fils')
        ->and($french->html("Rue 1\nAlger"))->toBe("Rue 1<br>\nAlger");

    // Un long texte se coupe avant d'etre inverse : son debut reste sur la premiere ligne
    $lines = explode('<br>', $arabic->html('أ ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي', 60));
    expect(count($lines))->toBeGreaterThan(1)->and($lines[0])->toEndWith("\u{FE83}");
});
