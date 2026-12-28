<?php

namespace App\Market;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Images montrees au public. Le fichier recu n'est jamais garde : l'image est redessinee en WebP, dans deux
 * tailles. Ni position GPS, ni contenu cache. Son nom est tire au hasard, sans rien dire du produit ni de la
 * boutique, et nginx la sert sans passer par PHP.
 */
class PublicImages
{
    public const DISK = 'media';

    /** Cote le plus long, en pixels : fiche, puis vignette (« -s »). */
    private const SIZES = ['' => 1400, '-s' => 480];

    private const QUALITY = 80;

    /** Au-dela, l'ouvrir demanderait trop de memoire. L'application reduit deja les photos avant l'envoi. */
    private const MAX_PIXELS = 25_000_000;

    /** @return list<string> regles de validation d'un envoi */
    public static function rules(): array
    {
        // Le contenu est examine, pas l'extension annoncee
        return ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,webp'];
    }

    /**
     * @return array{path: string, width: int, height: int, bytes: int}
     */
    public function store(UploadedFile $file, string $folder, string $field = 'file'): array
    {
        $image = $this->open($file, $field);
        $path = $this->name($folder);
        $bytes = 0;
        $size = [0, 0];

        foreach (self::SIZES as $suffix => $longest) {
            $scale = min(1, $longest / max(imagesx($image), imagesy($image)));
            $width = max(1, (int) round(imagesx($image) * $scale));
            $height = max(1, (int) round(imagesy($image) * $scale));
            $copy = imagecreatetruecolor($width, $height);
            imagealphablending($copy, false);
            imagesavealpha($copy, true);
            imagecopyresampled($copy, $image, 0, 0, 0, 0, $width, $height, imagesx($image), imagesy($image));

            ob_start();
            imagewebp($copy, null, self::QUALITY);
            $content = ob_get_clean();
            Storage::disk(self::DISK)->put("{$path}{$suffix}.webp", $content);
            $bytes += strlen($content);
            $size = $suffix === '' ? [$width, $height] : $size;
        }

        return ['path' => $path, 'width' => $size[0], 'height' => $size[1], 'bytes' => $bytes];
    }

    public function delete(?string $path): void
    {
        if ($path) {
            Storage::disk(self::DISK)->delete(array_map(fn (string $suffix) => "{$path}{$suffix}.webp", array_keys(self::SIZES)));
        }
    }

    /** Nouveau nom : l'ancienne adresse, peut-etre deja partagee, ne montre plus rien. */
    public function rename(string $path): string
    {
        $new = $this->name(Str::before($path, '/'));
        foreach (array_keys(self::SIZES) as $suffix) {
            if (Storage::disk(self::DISK)->exists("{$path}{$suffix}.webp")) {
                Storage::disk(self::DISK)->move("{$path}{$suffix}.webp", "{$new}{$suffix}.webp");
            }
        }

        return $new;
    }

    /** @return array{url: string, thumbnail: string}|null */
    public static function urls(?string $path): ?array
    {
        return $path ? ['url' => "/media/{$path}.webp", 'thumbnail' => "/media/{$path}-s.webp"] : null;
    }

    /** Reparti en sous-dossiers : un seul dossier de cent mille fichiers serait lent a parcourir. */
    private function name(string $folder): string
    {
        $name = Str::lower(Str::random(40));

        return $folder . '/' . substr($name, 0, 2) . '/' . $name;
    }

    private function open(UploadedFile $file, string $field): \GdImage
    {
        [$width, $height] = @getimagesize($file->path()) ?: [0, 0];

        if ($width * $height > self::MAX_PIXELS) {
            throw ValidationException::withMessages([$field => __('validation.image_too_large')]);
        }
        $image = $width && $height ? @imagecreatefromstring($file->getContent()) : false;

        if (!$image) {
            throw ValidationException::withMessages([$field => __('validation.image', ['attribute' => __('validation.attributes.image')])]);
        }
        // Un telephone enregistre la photo couchee, avec une note « a tourner » que la copie perdrait
        $orientation = $file->getMimeType() === 'image/jpeg' ? (@exif_read_data($file->path())['Orientation'] ?? 1) : 1;
        $angle = [3 => 180, 6 => -90, 8 => 90][$orientation] ?? 0;

        return $angle ? imagerotate($image, $angle, 0) : $image;
    }
}
