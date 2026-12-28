<?php

namespace App\AI;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;

/** Service qui parle l'API « chat completions » : NVIDIA, et la plupart des autres. */
final class OpenAiCompatibleModel implements LanguageModel
{
    /** @param  array<string, mixed>  $provider */
    public function __construct(
        private readonly array $provider,
        private readonly int $timeout,
        private readonly int $retries,
        private readonly int $deadline,
    ) {
    }

    public function isConfigured(): bool
    {
        $key = trim((string) ($this->provider['key'] ?? ''));

        // Un texte d'exemple laisse dans .env n'est pas une cle : rien ne doit partir avec
        return $key !== '' && !preg_match('/^(<|your|change|replace|xxx|example|sample|fake|dummy|test|todo|placeholder|none|null)/i', $key)
            && !preg_match('/(your[_-]|_here|xxxx|\.\.\.|…)/i', $key);
    }

    public function complete(string $instructions, string $text, array $schema, array $images = []): Completion
    {
        $model = $images ? $this->provider['vision_model'] : $this->provider['model'];
        $body = [
            'model' => $model,
            'temperature' => 0,
            'max_tokens' => 4096,
            'messages' => [
                ['role' => 'system', 'content' => $instructions . "\n\nAnswer with one JSON object only, matching this JSON schema:\n" . json_encode($schema, JSON_UNESCAPED_UNICODE)],
                ['role' => 'user', 'content' => $images ? [
                    ['type' => 'text', 'text' => $text],
                    ...array_map(fn (string $image) => ['type' => 'image_url', 'image_url' => ['url' => $image]], $images),
                ] : $text],
            ],
            'response_format' => ['type' => 'json_schema', 'json_schema' => ['name' => 'entry', 'strict' => true, 'schema' => $schema]],
            ...$this->provider['options'],
        ];
        $end = microtime(true) + $this->deadline;
        $input = $output = 0;

        for ($attempt = 0; ; $attempt++) {
            $response = $this->send($body, $model, $end);
            $status = $response?->status();

            if ($response?->successful()) {
                $input += (int) $response->json('usage.prompt_tokens');
                $output += (int) $response->json('usage.completion_tokens');

                if ($data = $this->json((string) $response->json('choices.0.message.content'))) {
                    return new Completion($data, $model, $input, $output);
                }
                $reason = 'unreadable answer';
            } elseif ($response && in_array($status, [400, 422], true) && isset($body['response_format'])) {
                // Ce modele ne sait pas suivre un schema impose : le schema reste ecrit dans la consigne
                unset($body['response_format']);

                continue;
            } else {
                $reason = $response ? "HTTP {$status}" : 'no answer in time';
            }
            // Une cle refusee ou une demande invalide le resteront ; une surcharge passe
            $temporary = !$response || $response->successful() || $status === 429 || $status >= 500;
            $pause = min(8, 2 ** $attempt);

            if (!$temporary || $attempt >= $this->retries || microtime(true) + $pause >= $end) {
                throw new ModelUnavailable($reason, $model, $input, $output);
            }
            Sleep::for($pause)->seconds();
        }
    }

    /** @param  array<string, mixed>  $body */
    private function send(array $body, string $model, float $end): ?Response
    {
        try {
            return Http::withToken($this->provider['key'])->acceptJson()->connectTimeout(5)
                ->timeout((int) max(1, min($this->timeout, $end - microtime(true))))
                ->post(rtrim($this->provider['url'], '/') . '/chat/completions', $body);
        } catch (ConnectionException) {
            return null;
        }
    }

    /**
     * Certains modeles entourent leur reponse de texte ou de balises.
     *
     * @return array<string, mixed>|null
     */
    private function json(string $content): ?array
    {
        $content = preg_replace('/<think>.*?<\/think>/s', '', $content) ?? $content;
        $start = strpos($content, '{');
        $stop = strrpos($content, '}');

        if ($start === false || $stop === false) {
            return null;
        }
        $data = json_decode(substr($content, $start, $stop - $start + 1), true);

        return is_array($data) && $data ? $data : null;
    }
}
