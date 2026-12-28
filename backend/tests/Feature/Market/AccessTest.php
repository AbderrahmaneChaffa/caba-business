<?php

use App\Http\Middleware\ApiRateLimiter;
use App\Models\MarketOrder;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

/** Routes nommees ainsi, avec leur adresse. */
function routesNamed(string $prefix): Illuminate\Support\Collection
{
    return collect(Route::getRoutes())->filter(fn ($route) => str_starts_with((string) $route->getName(), $prefix));
}

beforeEach(function () {
    Storage::fake('media');
    Notification::fake();
});

test('les adresses ouvertes sans compte sont une liste fermee', function () {
    $open = routesNamed('market.')->reject(fn ($route) => in_array('auth:sanctum', $route->gatherMiddleware(), true));
    // Sans la portee « market » : ce qui ne lit aucune annonce, ou demande la cle de la commande
    [$published, $others] = $open->partition(fn ($route) => in_array('market', $route->gatherMiddleware(), true));

    expect($published->map->getName()->sort()->values()->all())->toBe([
        'market.cart', 'market.home', 'market.listings.index', 'market.listings.show', 'market.orders.store', 'market.reports.store', 'market.stores.index', 'market.stores.show',
    ])->and($others->map->getName()->sort()->values()->all())->toBe([
        'market.orders.cancel', 'market.orders.claim', 'market.orders.claim.messages', 'market.orders.claim.settle', 'market.orders.find', 'market.orders.show', 'market.show',
    ]);
});

test('un compte d acheteur n ouvre aucune adresse d un commercant ni de l administration', function () {
    $ours = Company::create();
    openStore($ours);
    [, $token] = shopper();
    $routes = collect(Route::getRoutes())->filter(fn ($route) => preg_match('~^api/v1/(workspaces/\{workspace\}|admin)(/|$)~', $route->uri()));
    expect($routes->count())->toBeGreaterThan(200);
    $this->withoutMiddleware(ApiRateLimiter::class); // elle arreterait ce balayage avant la fin

    foreach ($routes as $route) {
        $path = preg_replace('/\{[^}]+\}/', (string) Str::uuid(), str_replace('{workspace}', $ours->workspace->id, Str::after($route->uri(), 'api/v1/')));
        $status = bearer($token, $route->methods()[0], $path)->getStatusCode();
        expect($status)->toBeIn([403, 404], "{$route->methods()[0]} {$path}");
    }
});

test('un commercant connecte ne voit pas plus qu un visiteur sur la vitrine', function () {
    $ours = Company::create();
    $theirs = Company::create();
    openStore($ours);
    openStore($theirs);
    $hidden = publish($ours, ['title' => 'Lampe en pause']);
    $ours->put("store/listings/{$hidden['id']}/status", ['action' => 'pause'])->assertOk();
    $shown = publish($ours, ['title' => 'Montre en ligne']);
    $placed = order([wants($shown)])->assertCreated();
    $number = $placed->json('data.0.number');

    foreach ([$ours, $theirs] as $company) {
        $headers = ['Authorization' => 'Bearer ' . $company->members['owner']->createToken('test')->plainTextToken];
        visitor("listings/{$hidden['slug']}", headers: $headers)->assertNotFound();
        expect(visitor('listings', headers: $headers)->json('data.*.title'))->toBe(['Montre en ligne']);
        // La commande passe par l'espace du vendeur, jamais par l'adresse de suivi sans sa cle
        visitor("orders/{$number}", headers: $headers)->assertNotFound();
        visitor("orders/{$number}/cancel", 'POST', headers: $headers)->assertNotFound();
    }
    $status = CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->where('number', $number)->value('status'));
    expect($status)->toBe('pending');
});
