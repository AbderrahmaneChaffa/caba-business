<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\IdempotencyKey;
use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletingScope;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Une saisie envoyee deux fois n'est enregistree qu'une fois : reponse perdue en route, double appui,
 * envoi apres une coupure. L'appareil joint a chaque saisie un identifiant (en-tete Idempotency-Key).
 */
class OnceOnly
{
    public const HEADER = 'Idempotency-Key';

    /**
     * Execute l'ecriture, ou rend l'operation deja enregistree avec cette cle. La cle et l'operation sont
     * dans la meme transaction : une saisie refusee ne laisse rien, et peut etre renvoyee corrigee.
     *
     * @template T of Model
     *
     * @param  class-string<T>  $model
     * @param  Closure(): T  $write  valide et enregistre la demande
     * @return T
     */
    public function run(Request $request, string $model, Closure $write): Model
    {
        $key = $request->header(self::HEADER);
        if ($key === null) {
            return $write();
        }
        if (!Str::isUuid($key)) {
            throw new ApiException(400, 'INVALID_IDEMPOTENCY_KEY', 'The Idempotency-Key header must be a UUID.');
        }
        $identity = ['workspace_id' => CurrentWorkspace::id(), 'user_id' => $request->user()->id, 'key' => Str::lower($key)];
        $fingerprint = $this->fingerprint($request);

        return DB::transaction(function () use ($model, $write, $identity, $fingerprint) {
            // Un envoi simultane avec la meme cle attend ici la fin du premier
            if (IdempotencyKey::insertOrIgnore([...$identity, 'id' => (string) Str::uuid(), 'fingerprint' => $fingerprint, 'created_at' => now()]) === 1) {
                $record = $write();
                IdempotencyKey::where($identity)->update(['record_id' => $record->getKey()]);

                return $record;
            }
            $known = IdempotencyKey::where($identity)->firstOrFail();
            $record = $model::withoutGlobalScope(SoftDeletingScope::class)->findOrFail($known->record_id);
            $isDeleted = method_exists($record, 'trashed') && $record->trashed();

            if ($isDeleted || !hash_equals($known->fingerprint, $fingerprint)) {
                throw new ApiException(409, 'ALREADY_RECORDED', 'This entry has already been recorded, with different content or deleted since.', [
                    'record' => $record->only(['id', 'code']),
                ]);
            }

            return $record;
        }, 3);
    }

    private function fingerprint(Request $request): string
    {
        return hash('sha256', $request->path() . "\n" . json_encode(Arr::sortRecursive($request->all()), JSON_THROW_ON_ERROR));
    }
}
