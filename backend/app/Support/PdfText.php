<?php

namespace App\Support;

use Com\Tecnick\Unicode\Bidi;
use Dompdf\FontMetrics;

/**
 * Prepare un texte pour dompdf, qui ne sait ni lier les lettres arabes ni ecrire de droite a gauche.
 * Les lignes sont donc coupees ici, puis chacune est mise dans l'ordre ou elle se dessine.
 */
final class PdfText
{
    private const FONT = 'DejaVu Sans';

    public function __construct(private readonly bool $isRtl, private readonly FontMetrics $metrics)
    {
    }

    /** @param  ?float  $width  largeur disponible, en points ; a donner des que le texte peut tenir sur deux lignes */
    public function html(?string $text, ?float $width = null, float $size = 9, bool $isBold = false): string
    {
        $text = trim((string) $text);

        if (!$this->isRtl && !self::isArabic($text)) {
            return nl2br(e($text), false);
        }
        $lines = [];

        foreach (preg_split('/\R/u', $text) as $paragraph) {
            $line = '';
            foreach ($width ? explode(' ', $paragraph) : [$paragraph] as $word) {
                $longer = $line === '' ? $word : "{$line} {$word}";
                if ($line !== '' && $this->width($longer, $size, $isBold) > $width) {
                    $lines[] = $line;
                    $longer = $word;
                }
                $line = $longer;
            }
            $lines[] = $line;
        }

        return implode('<br>', array_map(fn (string $line) => e($this->draw($line)), $lines));
    }

    private function width(string $text, float $size, bool $isBold): float
    {
        return $this->metrics->getTextWidth($this->draw($text), $this->metrics->getFont(self::FONT, $isBold ? 'bold' : 'normal'), $size);
    }

    private function draw(string $line): string
    {
        if ($line === '') {
            return '';
        }
        // « 0550 12 34 56 » ou « RC 16/00 B 25 » se lisent de gauche a droite, meme au milieu d'une phrase arabe
        $line = $this->isRtl ? preg_replace('/[\p{Latin}\d](?:[^\p{Arabic}]*[\p{Latin}\d])?/u', "\u{202A}$0\u{202C}", $line) : $line;
        $drawn = (new Bidi($line, null, null, $this->isRtl ? 'R' : 'L'))->getString();
        $drawn = str_replace(["\u{202A}", "\u{202C}"], '', $drawn);

        // La police n'a pas le dessin unique du mot « Allah » : il s'ecrit avec ses quatre lettres
        return str_replace("\u{FDF2}", "\u{FEEA}\u{FEE0}\u{FEDF}\u{FE8D}", $drawn);
    }

    private static function isArabic(string $text): bool
    {
        return preg_match('/\p{Arabic}|\p{Hebrew}/u', $text) === 1;
    }
}
