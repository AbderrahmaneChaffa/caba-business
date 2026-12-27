<?php

namespace App\Demo;

use App\Models\User;
use App\Models\Workspace;
use Closure;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Auth;
use RuntimeException;

/**
 * Appelle la vraie API au nom d'un compte de demonstration : validation, permissions, calculs et
 * journal s'appliquent comme pour une personne. Aucune donnee n'est ecrite a cote de ces regles.
 */
class DemoClient
{
    /**
     * @param  array<string, User>  $members  un compte par role
     */
    public function __construct(private readonly Workspace $workspace, private readonly array $members)
    {
        // La limite de 60 requetes par minute protege des clients reels, pas de cette commande
        app()->instance(ThrottleRequests::class, new class {
            public function handle(Request $request, Closure $next)
            {
                return $next($request);
            }
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function post(string $path, array $data, string $as = 'owner'): array
    {
        return $this->send('POST', $path, $data, $as);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function put(string $path, array $data, string $as = 'owner'): array
    {
        return $this->send('PUT', $path, $data, $as);
    }

    /**
     * @return array<string, mixed>
     */
    public function get(string $path, string $as = 'owner'): array
    {
        return $this->send('GET', $path, [], $as);
    }

    /**
     * @return array<string, mixed>
     */
    public function upload(string $path, UploadedFile $file, string $type, string $as = 'owner'): array
    {
        return $this->send('POST', $path, ['type' => $type], $as, $file);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function send(string $method, string $path, array $data, string $as, ?UploadedFile $file = null): array
    {
        self::forgetContext();
        Auth::guard('sanctum')->setUser($this->members[$as]->fresh());

        $server = ['HTTP_ACCEPT' => 'application/json', 'HTTP_USER_AGENT' => 'demo:setup'];
        $uri = "/api/v1/workspaces/{$this->workspace->id}/{$path}";
        $request = $file
            ? Request::create($uri, $method, $data, [], ['file' => $file], $server)
            : Request::create($uri, $method, [], [], [], $server + ['CONTENT_TYPE' => 'application/json'], json_encode($data, JSON_THROW_ON_ERROR));

        $response = app(Kernel::class)->handle($request);
        self::forgetContext();

        if (!$response->isSuccessful()) {
            throw new RuntimeException("Donnees de demonstration refusees ({$as}, {$method} {$path}, {$response->getStatusCode()}) : {$response->getContent()}");
        }

        return json_decode($response->getContent() ?: '{}', true)['data'] ?? [];
    }

    /** Chaque appel repart sans espace ni compte etablis, comme une nouvelle requete. */
    public static function forgetContext(): void
    {
        app()->forgetInstance('current_workspace_id');
        app()->forgetInstance('current_workspace');
        config(['workspace.id' => null]);
        Auth::forgetGuards();
    }
}
