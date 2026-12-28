<?php

namespace App\Services;

use App\AI\Completion;
use App\AI\EntryReader;
use App\AI\EntrySchema;
use App\AI\LanguageModel;
use App\AI\ModelUnavailable;
use App\Exceptions\ApiException;
use App\Models\AiUsageLog;
use App\Models\Document;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Features;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Relations\Relation;

/**
 * Assistant de saisie : une phrase ou une photo devient un formulaire prerempli.
 *
 * Il ne cree, ne modifie et ne valide rien. Seuls le texte ou les images fournis partent chez le fournisseur
 * d'IA, avec les listes d'unites, de devises et de categories : aucun client, fournisseur, produit ni montant.
 */
class Assistant
{
    /** Fonction de l'offre necessaire a chaque usage. */
    private const FEATURES = ['text' => 'ai_extraction', 'voice' => 'voice_assistant', 'document' => 'ocr'];

    public function __construct(
        private readonly LanguageModel $model,
        private readonly EntrySchema $schema,
        private readonly EntryReader $reader,
        private readonly PlanLimits $limits,
    ) {
    }

    /** @return array{state: string, provider: string, features: array<string, bool>, used: int, maximum: int|null} */
    public function status(Workspace $workspace): array
    {
        return [
            'state' => Features::artificialIntelligence(),
            'provider' => config('ai.providers.' . config('ai.provider') . '.name'),
            'features' => array_map(fn (string $feature) => $this->limits->includes($workspace, $feature), self::FEATURES),
            ...$this->usage($workspace),
        ];
    }

    /**
     * @param  'text'|'voice'  $source
     * @return array<string, mixed>
     */
    public function readText(Workspace $workspace, User $user, string $text, string $source, string $today): array
    {
        return $this->run($workspace, $user, $source, $text, $today, metadata: ['source' => $source, 'characters' => mb_strlen($text)]);
    }

    /**
     * @param  'purchase'|'expense'  $kind
     * @param  list<string>  $images  images en « data URL »
     * @return array<string, mixed>
     */
    public function readDocument(Workspace $workspace, User $user, string $kind, array $images, string $today, ?string $checksum = null): array
    {
        $result = $this->run($workspace, $user, 'document', 'Read this document.', $today, $kind, $images, ['source' => 'document', 'pages' => count($images)]);

        if ($checksum && $joined = $this->alreadyJoined($user, $kind, $checksum)) {
            // Le meme fichier en dit plus que le meme numero de facture
            $others = array_filter($result['notices'], fn (array $notice) => $notice['code'] !== 'duplicate');
            $result['notices'] = [['code' => 'duplicate_file', 'page' => "{$kind}s", ...$joined], ...$others];
        }

        return $result;
    }

    /** @return array{id: string, label: string}|null */
    private function alreadyJoined(User $user, string $kind, string $checksum): ?array
    {
        if (!$user->currentWorkspaceMembership->role->hasPermissionTo("view_{$kind}s")) {
            return null;
        }
        $ids = Document::where('checksum', $checksum)->where('related_type', $kind)->pluck('related_id');

        $record = Relation::getMorphedModel($kind)::whereKey($ids)->latest()->first(['id', 'code']);

        return $record ? ['id' => $record->id, 'label' => $record->code] : null;
    }

    /** @return array{used: int, maximum: int|null} */
    public function usage(Workspace $workspace): array
    {
        return [
            'used' => (int) AiUsageLog::withoutGlobalScope('workspace')->where('workspace_id', $workspace->id)
                ->where('created_at', '>=', now()->startOfMonth())->sum('total_tokens'),
            'maximum' => $this->limits->of($workspace)['max_ai_tokens_monthly'] ?? null,
        ];
    }

    /**
     * @param  list<string>  $images
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    private function run(Workspace $workspace, User $user, string $use, string $text, string $today, ?string $document = null, array $images = [], array $metadata = []): array
    {
        $this->ensureUsable($workspace, $use);
        ['instructions' => $instructions, 'schema' => $schema] = $this->schema->for($today, $document);
        $start = hrtime(true);
        // Avant toute reponse, on ne sait pas encore de quelle operation il s'agit
        $operation = $document ? ['purchase' => 'ocr_invoice', 'expense' => 'ocr_receipt'][$document] : 'voice_intent';

        try {
            $answer = $this->model->complete($instructions, $text, $schema, $images);
        } catch (ModelUnavailable $error) {
            $this->log($user, $operation, $error, $start, $metadata, $error->reason);

            throw new ApiException(503, 'AI_UNAVAILABLE', 'The assistant did not answer. Enter the operation yourself, or try again later.');
        }
        $data = $document ? [...$answer->data, 'kind' => $document] : $answer->data;
        $operation = $document ? $operation : (['purchase' => 'extract_purchase', 'expense' => 'extract_expense', 'sale' => 'extract_sale', 'question' => 'query'][$data['kind'] ?? ''] ?? $operation);
        $this->log($user, $operation, $answer, $start, $metadata);

        return $this->reader->read($data, $user->currentWorkspaceMembership->role, $today);
    }

    private function ensureUsable(Workspace $workspace, string $use): void
    {
        // L'offre d'abord : inutile d'annoncer une panne a qui n'aurait pas la fonction
        if (!$this->limits->includes($workspace, self::FEATURES[$use])) {
            throw new ApiException(403, 'FEATURE_NOT_IN_PLAN', 'Your plan does not include this feature.', ['feature' => $use]);
        }
        match (Features::artificialIntelligence()) {
            Features::AVAILABLE => null,
            // Rien n'est en panne : le service n'est pas encore branche
            Features::COMING_SOON => throw new ApiException(403, 'FEATURE_COMING_SOON', 'This feature is not available yet.'),
            // Coupe par l'administration pour tous, par exemple si son cout derape
            Features::DISABLED => throw new ApiException(503, 'AI_UNAVAILABLE', 'The assistant is not available.'),
        };
        ['used' => $used, 'maximum' => $maximum] = $this->usage($workspace);

        // Le cout d'une lecture ne se connait qu'apres : la derniere du mois peut depasser un peu
        if ($maximum !== null && $used >= $maximum) {
            throw new ApiException(403, 'AI_QUOTA_EXCEEDED', 'The monthly allowance of the assistant is used up.');
        }
    }

    /** @param  array<string, mixed>  $metadata */
    private function log(User $user, string $operation, Completion|ModelUnavailable $result, int $start, array $metadata, ?string $error = null): void
    {
        $price = config('ai.providers.' . config('ai.provider') . '.price');
        $cost = BigDecimal::of($price['input'])->multipliedBy($result->inputTokens)->plus(BigDecimal::of($price['output'])->multipliedBy($result->outputTokens));

        AiUsageLog::create([
            'user_id' => $user->id,
            'operation' => $operation,
            'model' => $result->model,
            'input_tokens' => $result->inputTokens,
            'output_tokens' => $result->outputTokens,
            'total_tokens' => $result->inputTokens + $result->outputTokens,
            'estimated_cost' => (string) $cost->dividedBy(1_000_000, 6, RoundingMode::HalfUp),
            'duration_ms' => intdiv(hrtime(true) - $start, 1_000_000),
            'status' => $error === null ? 'success' : ($error === 'no answer in time' ? 'timeout' : 'error'),
            'error_message' => $error,
            'request_metadata' => $metadata,
        ]);
    }
}
