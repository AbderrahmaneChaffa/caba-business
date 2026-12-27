<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Invoice;
use App\Models\Workspace;
use App\Support\InvoiceSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Identite imprimee sur les factures, numerotation et logo. */
class InvoiceSettingsController extends Controller
{
    /** Cote le plus long du logo enregistre, en pixels : net a l'impression, sans alourdir chaque PDF. */
    private const LOGO_SIZE = 600;

    public function show(): JsonResponse
    {
        return $this->current();
    }

    public function update(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            ...array_fill_keys(InvoiceSettings::IDENTITY, ['sometimes', 'nullable', 'string', 'max:255']),
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'tax_label' => ['sometimes', 'nullable', 'string', 'max:40'],
            'footer' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'language' => ['sometimes', Rule::in(Invoice::LANGUAGES)],
            // Un prefixe commun melangerait les deux suites de numeros
            'invoice_prefix' => ['sometimes', 'string', 'regex:/^[A-Z][A-Z0-9]{0,7}$/'],
            'credit_note_prefix' => ['sometimes', 'string', 'regex:/^[A-Z][A-Z0-9]{0,7}$/'],
            'first_number' => ['sometimes', 'integer', 'between:1,999999'],
        ]);
        $before = InvoiceSettings::get();
        $merged = [...$before, ...$data];

        if ($merged['invoice_prefix'] === $merged['credit_note_prefix']) {
            throw ValidationException::withMessages(['credit_note_prefix' => __('validation.different', ['attribute' => 'credit_note_prefix', 'other' => 'invoice_prefix'])]);
        }
        if (isset($data['first_number'])) {
            $data['first_number_year'] = (int) substr($this->today(), 0, 4);
        }
        InvoiceSettings::put($data);
        $this->log($workspace, $before);

        return $this->current();
    }

    public function logo(): StreamedResponse
    {
        $path = InvoiceSettings::get()['logo_path'];
        abort_unless($path && Storage::disk('private')->exists($path), 404);

        return Storage::disk('private')->response($path, 'logo.png', ['Content-Type' => 'image/png', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }

    /** L'image est redessinee : ni metadonnees, ni contenu cache dans le fichier. Les anciens logos restent, d'anciennes factures les citent. */
    public function storeLogo(Request $request, Workspace $workspace): JsonResponse
    {
        $request->validate(['logo' => ['required', 'file', 'max:2048', 'mimes:jpg,jpeg,png,webp', 'dimensions:max_width=6000,max_height=6000']]);
        $image = @imagecreatefromstring($request->file('logo')->getContent());

        if (!$image) {
            throw ValidationException::withMessages(['logo' => __('validation.image', ['attribute' => 'logo'])]);
        }
        $scale = min(1, self::LOGO_SIZE / max(imagesx($image), imagesy($image)));
        $logo = imagescale($image, max(1, (int) (imagesx($image) * $scale)), max(1, (int) (imagesy($image) * $scale)), IMG_BICUBIC);
        imagesavealpha($logo, true);
        ob_start();
        imagepng($logo);
        $path = "workspaces/{$workspace->id}/branding/" . Str::uuid() . '.png';
        abort_unless(Storage::disk('private')->put($path, ob_get_clean()), 500, 'The logo could not be stored.');

        return $this->replaceLogo($workspace, $path);
    }

    public function destroyLogo(Workspace $workspace): JsonResponse
    {
        return $this->replaceLogo($workspace, null);
    }

    private function replaceLogo(Workspace $workspace, ?string $path): JsonResponse
    {
        $before = InvoiceSettings::get();
        InvoiceSettings::put(['logo_path' => $path]);
        $this->log($workspace, $before);

        return $this->current();
    }

    /** @param  array<string, mixed>  $before */
    private function log(Workspace $workspace, array $before): void
    {
        $changes = array_diff_assoc(InvoiceSettings::get(), $before);

        if ($changes) {
            AuditLog::record($workspace, 'updated', array_intersect_key($before, $changes), $changes);
        }
    }

    private function current(): JsonResponse
    {
        $settings = InvoiceSettings::get();
        $year = (int) substr($this->today(), 0, 4);
        $last = Invoice::where('kind', 'invoice')->where('series', "{$settings['invoice_prefix']}-{$year}")->max('sequence');

        return response()->json(['data' => [
            ...Arr::except($settings, ['logo_path', 'first_number_year']),
            'has_logo' => $settings['logo_path'] !== null,
            'first_number' => $settings['first_number_year'] === $year ? $settings['first_number'] : 1,
            // Une fois la premiere facture de l'annee faite, les numeros se suivent
            'can_set_first_number' => $last === null,
            'next_number' => sprintf('%s-%d-%04d', $settings['invoice_prefix'], $year, $last ? $last + 1 : ($settings['first_number_year'] === $year ? $settings['first_number'] : 1)),
        ]]);
    }
}
