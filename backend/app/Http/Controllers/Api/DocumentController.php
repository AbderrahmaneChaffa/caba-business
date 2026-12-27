<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Document;
use App\Models\Workspace;
use App\Services\PlanLimits;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/**
 * Pieces jointes d'une fiche. Le type de fiche vient de la route, qui porte aussi les permissions
 * correspondantes : consulter ou modifier un voyage, un achat, une depense.
 */
class DocumentController extends Controller
{
    private const DISK = 'private';

    public function __construct(private readonly PlanLimits $limits)
    {
    }

    public function index(Workspace $workspace, string $record, string $type): JsonResponse
    {
        $documents = $this->of($type, $record)->with('uploadedBy')->latest()->get();

        return response()->json(['data' => $documents->map($this->format(...))]);
    }

    public function store(Request $request, Workspace $workspace, string $record, string $type): JsonResponse
    {
        $this->owner($type, $record);
        $data = $request->validate([
            // Le contenu est examine, pas seulement l'extension annoncee
            'file' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,webp,pdf'],
            'type' => ['required', Rule::in(Document::TYPES)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
        $file = $data['file'];
        [$width, $height] = str_starts_with($file->getMimeType(), 'image/') ? getimagesize($file->path()) ?: [null, null] : [null, null];

        $path = Storage::disk(self::DISK)->putFileAs(
            "workspaces/{$workspace->id}/documents", $file, Str::uuid() . '.' . $file->extension()
        );
        abort_if($path === false, 500, 'The file could not be stored.');

        try {
            $document = DB::transaction(function () use ($workspace, $record, $type, $request, $data, $file, $path, $width, $height) {
                $this->limits->ensureStorageFor($file->getSize());

                return Document::create([
                    'uploaded_by' => $request->user()->id,
                    'type' => $data['type'],
                    'file_path' => $path,
                    'file_name' => Str::limit(basename($file->getClientOriginalName()), 180, ''),
                    'mime_type' => $file->getMimeType(),
                    'file_size' => $file->getSize(),
                    'checksum' => hash_file('sha256', $file->path()),
                    'width' => $width,
                    'height' => $height,
                    'related_type' => $type,
                    'related_id' => $record,
                    'notes' => $data['notes'] ?? null,
                ]);
            });
        } catch (Throwable $error) {
            Storage::disk(self::DISK)->delete($path);

            throw $error;
        }

        return response()->json(['data' => $this->format($document->load('uploadedBy'))], 201);
    }

    public function file(Workspace $workspace, string $record, string $document, string $type): StreamedResponse
    {
        $document = $this->of($type, $record)->findOrFail($document);

        return Storage::disk(self::DISK)->response($document->file_path, $document->file_name, [
            'Content-Type' => $document->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function destroy(Workspace $workspace, string $record, string $document, string $type): Response
    {
        $document = $this->of($type, $record)->findOrFail($document);
        $document->delete();
        Storage::disk(self::DISK)->delete($document->file_path);

        return response()->noContent();
    }

    /** Fiche de cet espace, sinon 404. */
    private function owner(string $type, string $record): Model
    {
        return Relation::getMorphedModel($type)::findOrFail($record);
    }

    private function of(string $type, string $record)
    {
        $this->owner($type, $record);

        return Document::where('related_type', $type)->where('related_id', $record);
    }

    /** @return array<string, mixed> */
    private function format(Document $document): array
    {
        return [
            ...$document->only(['id', 'type', 'file_name', 'mime_type', 'file_size', 'notes', 'created_at']),
            'uploaded_by' => $document->uploadedBy?->name,
        ];
    }
}
