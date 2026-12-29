<?php

namespace App\Support;

use App\Demo\DemoGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Laravel\Sanctum\NewAccessToken;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * Session de l'application web. Le jeton voyage dans un cookie HttpOnly : un script injecte dans la page ne peut
 * pas le lire. Un second cookie, lisible, donne le numero de la session et rien de secret.
 *
 * L'application annonce sa session dans un en-tete. Sans lui le cookie est ignore : un autre site ne peut pas
 * envoyer cet en-tete, donc pas agir au nom de la personne (CSRF). Et un onglet reste ouvert sur un ancien
 * compte ne peut pas agir au nom du suivant.
 */
final class BrowserSession
{
    public const HEADER = 'X-Session';

    public const COOKIE = 'caba_session';

    public const MARKER = 'caba_session_id';

    /** Plus long que le jeton : sans reseau, un appareil personnel peut encore saisir apres son expiration. */
    private const MARKER_DAYS = 30;

    /** Vrai pour l'application web. Un autre client de l'API recoit son jeton dans la reponse. */
    public static function isAskedBy(Request $request): bool
    {
        return $request->hasHeader(self::HEADER);
    }

    /** Jeton du cookie, s'il est celui de la session annoncee. */
    public static function token(Request $request): ?string
    {
        $token = $request->cookies->get(self::COOKIE);

        return is_string($token) && Str::before($token, '|') === $request->header(self::HEADER) ? $token : null;
    }

    public static function open(Request $request, JsonResponse $response, NewAccessToken $token, bool $remember): JsonResponse
    {
        $end = $token->accessToken->expires_at;
        $id = $token->accessToken->getKey();

        // 0 : jusqu'a la fermeture du navigateur
        return self::send($request, $response, $token->plainTextToken, $id . ($remember ? '.1' : '.0'), $remember
            ? [$end ?? now()->addMinutes((int) config('sanctum.expiration')), $end ?? now()->addDays(self::MARKER_DAYS)]
            : [0, 0]);
    }

    public static function close(Request $request, JsonResponse $response): JsonResponse
    {
        return self::isAskedBy($request) ? self::send($request, $response, null, null, [1, 1]) : $response;
    }

    /** @param  array{\DateTimeInterface|int, \DateTimeInterface|int}  $ends */
    private static function send(Request $request, JsonResponse $response, ?string $token, ?string $marker, array $ends): JsonResponse
    {
        $isSecure = $request->isSecure() || !DemoGuard::allows();

        return $response
            ->withCookie(new Cookie(self::COOKIE, $token, $ends[0], '/api', null, $isSecure, true, false, Cookie::SAMESITE_STRICT))
            ->withCookie(new Cookie(self::MARKER, $marker, $ends[1], '/', null, $isSecure, false, false, Cookie::SAMESITE_STRICT));
    }
}
