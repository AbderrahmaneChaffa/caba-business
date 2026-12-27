<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AiUsageLog;
use App\Models\Workspace;
use App\Services\Assistant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

/** Propose un formulaire prerempli. Aucune de ces routes n'enregistre une operation. */
class AssistantController extends Controller
{
    public function __construct(private readonly Assistant $assistant)
    {
    }

    public function show(Workspace $workspace): JsonResponse
    {
        return response()->json(['data' => $this->assistant->status($workspace)]);
    }

    public function text(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'text' => ['required', 'string', 'min:3', 'max:2000'],
            'source' => ['nullable', 'in:text,voice'],
        ]);
        $source = $data['source'] ?? 'text';
        $this->need($request, $source === 'voice' ? 'use_voice_assistant' : 'use_ai_extraction');

        return response()->json(['data' => $this->assistant->readText($workspace, $request->user(), $data['text'], $source, $this->today())]);
    }

    /** Les pages sont preparees par le navigateur : des images reduites, sans la position GPS de la photo. */
    public function document(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', 'in:purchase,expense'],
            // Empreinte du fichier d'origine, calculee par le navigateur
            'checksum' => ['nullable', 'regex:/^[0-9a-f]{64}$/'],
            'pages' => ['required', 'array', 'min:1', 'max:3'],
            'pages.*' => ['required', 'file', 'max:4096', 'mimes:jpg,jpeg,png,webp'],
        ]);
        $this->need($request, $data['kind'] === 'purchase' ? 'create_purchases' : 'create_expenses');
        $images = array_map(fn (UploadedFile $page) => 'data:' . $page->getMimeType() . ';base64,' . base64_encode($page->getContent()), array_values($data['pages']));

        return response()->json(['data' => $this->assistant->readDocument($workspace, $request->user(), $data['kind'], $images, $this->today(), $data['checksum'] ?? null)]);
    }

    /** Consommation du mois par personne. */
    public function usage(Workspace $workspace): JsonResponse
    {
        $people = AiUsageLog::where('created_at', '>=', now()->startOfMonth())->with('user:id,name')
            ->groupBy('user_id')->selectRaw("user_id, count(*) as count, count(*) filter (where status <> 'success') as failed, sum(total_tokens) as tokens")
            ->orderByDesc('tokens')->get();

        return response()->json(['data' => [
            ...$this->assistant->usage($workspace),
            'people' => $people->map(fn (AiUsageLog $row) => ['id' => $row->user_id, 'name' => $row->user?->name, 'count' => (int) $row->count, 'failed' => (int) $row->failed, 'tokens' => (int) $row->tokens]),
        ]]);
    }

    private function need(Request $request, string $permission): void
    {
        if (!$request->user()->currentWorkspaceMembership->role->hasPermissionTo($permission)) {
            throw new ApiException(403, 'ACCESS_DENIED', "This action requires the following permission: {$permission}");
        }
    }
}
