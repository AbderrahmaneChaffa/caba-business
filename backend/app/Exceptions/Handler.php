<?php

namespace App\Exceptions;

use App\Models\PlatformLog;
use Illuminate\Foundation\Exceptions\Handler as ExceptionHandler;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Throwable;

class Handler extends ExceptionHandler
{
    /**
     * A list of exception types with their corresponding custom log levels.
     *
     * @var array<class-string<\Throwable>, \Psr\Log\LogLevel::*>
     */
    protected $levels = [
        //
    ];

    /**
     * A list of the exception types that are not reported.
     *
     * @var array<int, class-string<\Throwable>>
     */
    protected $dontReport = [
        //
    ];

    /**
     * A list of the inputs that are never flashed to the session on validation exceptions.
     *
     * @var array<int, string>
     */
    protected $dontFlash = [
        'current_password',
        'password',
        'password_confirmation',
        'two_factor_code',
        'two_factor_recovery_codes',
    ];

    /**
     * Register the exception handling callbacks for the application.
     */
    public function register(): void
    {
        $this->reportable(function (Throwable $e) {
            $this->logFailure($e);
        });

        // Validation exceptions - return JSON for API
        $this->renderable(function (ValidationException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'message' => 'The given data was invalid.',
                    'errors' => $e->errors(),
                    'error' => [
                        'code' => 'VALIDATION_ERROR',
                        'message' => 'The given data was invalid.',
                        'details' => $e->errors(),
                    ]
                ], 422);
            }
        });

        // Authentication exceptions
        $this->renderable(function (AuthenticationException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'UNAUTHENTICATED',
                        'message' => 'Unauthenticated.',
                    ]
                ], 401);
            }
        });

        // Authorization exceptions
        $this->renderable(function (AuthorizationException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'UNAUTHORIZED',
                        'message' => 'This action is unauthorized.',
                    ]
                ], 403);
            }
        });

        // Model not found
        $this->renderable(function (ModelNotFoundException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'NOT_FOUND',
                        'message' => 'Resource not found.',
                    ]
                ], 404);
            }
        });

        // Deux enregistrements simultanes de la meme valeur unique : la base a refuse le second
        $this->renderable(function (UniqueConstraintViolationException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'CONFLICT',
                        'message' => 'This value has just been used by another record.',
                    ]
                ], 409);
            }
        });

        // Not found HTTP exception
        $this->renderable(function (NotFoundHttpException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'NOT_FOUND',
                        'message' => 'Endpoint not found.',
                    ]
                ], 404);
            }
        });

        // Rate limiting
        $this->renderable(function (TooManyRequestsHttpException $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'RATE_LIMITED',
                        'message' => 'Too many requests. Please try again later.',
                        'retry_after' => (int) ($e->getHeaders()['Retry-After'] ?? 60),
                    ]
                ], 429, $e->getHeaders());
            }
        });

        // Refus HTTP explicites (abort, middlewares)
        $this->renderable(function (HttpExceptionInterface $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => match ($e->getStatusCode()) {
                            400 => 'BAD_REQUEST',
                            401 => 'UNAUTHENTICATED',
                            403 => 'ACCESS_DENIED',
                            404 => 'NOT_FOUND',
                            405 => 'METHOD_NOT_ALLOWED',
                            503 => 'SERVICE_UNAVAILABLE',
                            default => 'HTTP_ERROR',
                        },
                        'message' => $e->getMessage() ?: 'Request refused.',
                    ]
                ], $e->getStatusCode(), $e->getHeaders());
            }
        });

        // Pannes : le detail va dans les journaux. Le message (SQL compris) n'est renvoye qu'en mode debug,
        // et jamais la pile d'appels, dont les arguments peuvent contenir un mot de passe.
        $this->renderable(function (Throwable $e, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'error' => [
                        'code' => 'INTERNAL_ERROR',
                        'message' => config('app.debug') ? $e->getMessage() : 'An internal error occurred.',
                    ]
                ], 500);
            }
        });
    }

    /**
     * Panne visible dans l'administration : ou et quoi, jamais le message, qui peut contenir des donnees
     * d'un commercant. Une meme panne n'est notee qu'une fois par heure.
     */
    private function logFailure(Throwable $e): void
    {
        $where = Str::after($e->getFile(), base_path() . DIRECTORY_SEPARATOR) . ':' . $e->getLine();
        try {
            if (Cache::add('platform-failure:' . md5($e::class . $where), true, 3600)) {
                PlatformLog::record(PlatformLog::SYSTEM, 'exception', details: [
                    'class' => $e::class,
                    'where' => $where,
                    'route' => app()->runningInConsole() ? 'console' : request()->method() . ' ' . request()->route()?->uri(),
                ]);
            }
        } catch (Throwable) {
            // La base ou Redis est en panne : la trace complete reste dans storage/logs
        }
    }
}
