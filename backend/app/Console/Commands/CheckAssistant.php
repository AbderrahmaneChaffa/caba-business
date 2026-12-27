<?php

namespace App\Console\Commands;

use App\AI\EntrySchema;
use App\AI\LanguageModel;
use App\AI\ModelUnavailable;
use Illuminate\Console\Command;

/** A lancer apres avoir change la cle ou le modele. N'envoie que des textes et une image inventes ici. */
class CheckAssistant extends Command
{
    protected $signature = 'ai:check';

    protected $description = 'Verifie que le service d\'IA repond et comprend deux phrases et une photo de test';

    public function handle(LanguageModel $model, EntrySchema $schema): int
    {
        $provider = config('ai.providers.' . config('ai.provider'));
        if (!$model->isConfigured()) {
            $this->error("Aucune cle valable pour {$provider['name']} : renseignez-la dans backend/.env, puis relancez cette commande.");

            return self::FAILURE;
        }
        $today = now()->toDateString();
        $checks = [
            'Phrase en francais' => [null, 'Hier j\'ai payé le taxi 45 euros à Istanbul', [], ['kind' => 'expense', 'total' => '45', 'currency' => 'EUR']],
            'Phrase en arabe algerien' => [null, 'بعت لكريم 3 ساعات ب 2500 دينار للوحدة', [], ['kind' => 'sale', 'currency' => 'DZD']],
            'Photo d\'un recu' => ['expense', 'Read this document.', [$this->receipt()], ['total' => '150', 'currency' => 'EUR']],
        ];
        $failed = 0;

        foreach ($checks as $name => [$document, $text, $images, $expected]) {
            ['instructions' => $instructions, 'schema' => $form] = $schema->for($today, $document);
            $start = hrtime(true);
            try {
                $answer = $model->complete($instructions, $text, $form, $images);
                $wrong = array_diff_assoc($expected, array_map(fn (mixed $value) => is_string($value) && is_numeric($value) ? (string) (float) $value : (is_array($value) ? '' : $value), $answer->data));
                $result = $wrong ? 'repond, mais a mal lu : ' . implode(', ', array_keys($wrong)) : 'correct';
            } catch (ModelUnavailable $error) {
                [$wrong, $result] = [true, "echec ({$error->reason})"];
            }
            $failed += $wrong ? 1 : 0;
            $this->line(sprintf('%-26s %s, %.1f s', $name, $result, (hrtime(true) - $start) / 1e9));
        }
        $failed ? $this->error("{$failed} verification(s) sur " . count($checks) . ' en echec.') : $this->info('L\'assistant est pret.');

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function receipt(): string
    {
        $image = imagecreatetruecolor(260, 120);
        imagefill($image, 0, 0, imagecolorallocate($image, 255, 255, 255));
        $black = imagecolorallocate($image, 0, 0, 0);
        foreach (['HOTEL TEST', 'Receipt 12', '2026-12-20', 'TOTAL PAID: 150.00 EUR'] as $index => $line) {
            imagestring($image, 5, 16, 12 + 25 * $index, $line, $black);
        }
        ob_start();
        imagepng(imagescale($image, 1040, 480, IMG_NEAREST_NEIGHBOUR));

        return 'data:image/png;base64,' . base64_encode((string) ob_get_clean());
    }
}
