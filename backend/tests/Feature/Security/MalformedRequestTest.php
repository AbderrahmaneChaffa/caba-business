<?php

use App\Models\Workspace;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\Route;

require_once __DIR__ . '/../Catalog/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

/** Adresses de l'API qui repondent a cette condition, en « METHODE chemin ». */
function addresses(Closure $kept): array
{
    return collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RouteDefinition $route) => str_starts_with($route->uri(), 'api/v1/') && $kept($route))
        ->map(fn (RouteDefinition $route) => $route->methods()[0] . ' ' . $route->uri())
        ->unique()->values()->all();
}

/** Reponses 5xx de ces adresses, une fois {workspace} remplace et les autres identifiants donnes par $value. */
function breakdowns(string $token, Workspace $workspace, array $addresses, string $value, string $query = ''): array
{
    $found = [];
    foreach ($addresses as $address) {
        [$method, $uri] = explode(' ', $address);
        $path = preg_replace('/\{[a-zA-Z]+\??\}/', $value, str_replace('{workspace}', $workspace->id, $uri));
        $answer = bearer($token, $method, substr($path, 7) . $query);
        if ($answer->getStatusCode() >= 500) {
            $found[] = "{$address} : " . ($answer->exception?->getMessage() ?? $answer->getStatusCode());
        }
    }

    return $found;
}

beforeEach(function () {
    $this->company = Company::create('admin');
    subscribe($this->company, 'business');
    $this->owner = $this->company->members['owner']->createToken('test')->plainTextToken;
    $this->withoutMiddleware(App\Http\Middleware\ApiRateLimiter::class);
});

it('repond « introuvable » a un identifiant mal forme ou inconnu, jamais par une panne', function (string $value) {
    $withIdentifier = fn (RouteDefinition $route) => array_diff($route->parameterNames(), ['workspace']) !== [];
    [, $admin] = superAdmin();
    $platform = fn (RouteDefinition $route) => str_starts_with($route->uri(), 'api/v1/admin');

    expect(breakdowns($this->owner, $this->company->workspace, addresses(fn ($route) => $withIdentifier($route) && !$platform($route)), $value))->toBe([]);

    $adminOnly = addresses(fn ($route) => $withIdentifier($route) && $platform($route));
    expect($adminOnly)->not->toBeEmpty()
        ->and(breakdowns($admin, $this->company->workspace, $adminOnly, $value))->toBe([]);
})->with(['mal forme' => 'pas-un-identifiant', 'inconnu' => '00000000-0000-4000-8000-000000000000']);

/** Listes et rapports, avec les filtres que lit le controleur de chacun. @return array<string, list<string>> */
function lists(): array
{
    $lists = [];
    foreach (Route::getRoutes()->getRoutes() as $route) {
        // health/watch repond 503 ici, a raison : ni file d'attente ni planificateur ne tournent pendant les tests
        if (!str_starts_with($route->uri(), 'api/v1/') || $route->methods()[0] !== 'GET' || str_ends_with($route->uri(), 'health/watch')
            || array_diff($route->parameterNames(), ['workspace', 'report']) !== []) {
            continue;
        }
        $source = file_get_contents((new ReflectionClass($route->getControllerClass()))->getFileName());
        preg_match_all("/['\"]([a-z_]*(?:_id|_ids|_date|_at|from|to|date|month|search|status|type|sort|direction|page|period|group|kind|unread|active|year|days))['\"]/", $source, $names);
        $lists["GET {$route->uri()}"] = array_values(array_unique(['page', 'per_page', 'search', ...$names[1]]));
    }

    return $lists;
}

it('refuse un filtre mal forme sans panne', function (string $value) {
    [, $admin] = superAdmin();
    $lists = lists();
    expect(count($lists))->toBeGreaterThan(40);

    foreach ($lists as $address => $names) {
        $token = str_contains($address, '/admin') ? $admin : $this->owner;
        // Chaque filtre seul : le refus du premier ne doit pas cacher la panne d'un autre
        foreach ($names as $name) {
            $query = '?' . http_build_query([$name => $value]);
            expect(breakdowns($token, $this->company->workspace, [$address], 'sales', $query))->toBe([], "{$address}{$query}");
        }
    }
})->with(['texte' => 'pas-une-valeur', 'ponctuation' => "'\"\\%", 'negatif' => '-1', 'enorme' => '99999999999999999999']);

it('refuse une liste a la place d\'un filtre simple sans panne', function () {
    [, $admin] = superAdmin();
    foreach (lists() as $address => $names) {
        foreach ($names as $name) {
            expect(breakdowns(str_contains($address, '/admin') ? $admin : $this->owner, $this->company->workspace, [$address], 'sales', "?{$name}[]=x"))
                ->toBe([], "{$address}?{$name}[]");
        }
    }
});
