<?php

namespace App\Support;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Dompdf\Dompdf;
use Dompdf\Options;

/** Mise en page commune aux PDF : police, numeros de page, ecriture arabe et nombres. */
final class PdfDocument
{
    /** @param  array<string, mixed>  $data */
    public static function render(string $view, array $data, string $language, string $title, bool $isLandscape = false): string
    {
        $pdf = new Dompdf(new Options([
            'defaultFont' => 'DejaVu Sans', 'isFontSubsettingEnabled' => true, 'isRemoteEnabled' => false, 'isPhpEnabled' => false,
            'fontCache' => storage_path('framework/cache'), 'tempDir' => sys_get_temp_dir(),
        ]));
        $isRtl = $language === 'ar';
        $text = new PdfText($isRtl, $pdf->getFontMetrics());

        $pdf->setPaper('A4', $isLandscape ? 'landscape' : 'portrait');
        $pdf->loadHtml(view($view, [...$data, 'isRtl' => $isRtl, 't' => $text->html(...), 'amount' => self::amount(...), 'quantity' => self::quantity(...)])->render(), 'UTF-8');
        $pdf->render();

        $canvas = $pdf->getCanvas();
        $canvas->page_text($canvas->get_width() / 2 - 17, $canvas->get_height() - 30, '{PAGE_NUM} / {PAGE_COUNT}', $pdf->getFontMetrics()->getFont('DejaVu Sans'), 7, [0.45, 0.45, 0.45]);
        $pdf->addInfo('Title', $title);

        return $pdf->output();
    }

    /** « 1 250,00 », en espaces insecables. */
    public static function amount(string $value): string
    {
        [$whole, $cents] = explode('.', (string) BigDecimal::of($value)->toScale(2, RoundingMode::HalfEven));

        return self::grouped($whole) . ',' . $cents;
    }

    /** Au plus six decimales, sans zeros inutiles. */
    public static function quantity(string $value): string
    {
        [$whole, $rest] = [...explode('.', (string) BigDecimal::of($value)->toScale(6, RoundingMode::HalfEven)), ''];
        $rest = rtrim($rest, '0');

        return self::grouped($whole) . ($rest === '' ? '' : ",{$rest}");
    }

    private static function grouped(string $whole): string
    {
        return preg_replace('/\B(?=(\d{3})+(?!\d))/', "\u{00A0}", $whole);
    }
}
