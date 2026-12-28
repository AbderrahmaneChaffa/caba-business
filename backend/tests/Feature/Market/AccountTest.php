<?php

use App\Models\CustomerAddress;
use App\Models\MarketOrder;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\MarketOrderUpdate;
use App\Notifications\ResetPassword;
use App\Notifications\VerifyEmail;
use App\Support\CurrentWorkspace;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

/** Acheteur connecte, adresse e-mail confirmee. @return array{User, string} */
function shopper(string $email = 'amina@example.test', bool $isVerified = true): array
{
    $user = User::factory()->create(['email' => $email, 'account' => 'customer', 'email_verified_at' => $isVerified ? now() : null]);

    return [$user, $user->createToken('test')->plainTextToken];
}

/** Requete d'un acheteur connecte. */
function buyer(string $token, string $path, string $method = 'GET', array $data = [], array $headers = []): TestResponse
{
    return visitor($path, $method, $data, ['Authorization' => "Bearer {$token}", ...$headers]);
}

function home(array $data = []): array
{
    return ['contact_name' => 'Amina Haddad', 'contact_phone' => '0661 22 33 44', 'wilaya' => 16, 'commune' => 'Hydra', 'address' => '5 rue des Pins', ...$data];
}

/** Commande envoyee par un acheteur connecte. */
function orderAs(string $token, array $listing, array $data = []): TestResponse
{
    $data = [...home(), 'lines' => [wants($listing)], 'expected_total' => '2900', ...$data];

    return buyer($token, 'orders', 'POST', $data, ['Idempotency-Key' => (string) Str::uuid()]);
}

beforeEach(function () {
    Storage::fake('media');
    Notification::fake();
});

test('un acheteur ouvre un compte sans espace de travail', function () {
    openMarket();
    $data = ['name' => 'Amina Haddad', 'email' => 'amina@example.test', 'password' => 'motdepasse123', 'password_confirmation' => 'motdepasse123', 'account' => 'customer', 'workspace_name' => 'Ignore'];
    $response = $this->postJson('/api/v1/auth/register', $data)->assertCreated()->assertJsonPath('user.account', 'customer')->assertJsonPath('workspace', null)->assertJsonPath('user.current_workspace', null);
    $user = User::where('email', 'amina@example.test')->sole();

    expect(Workspace::count())->toBe(0);
    Notification::assertSentTo($user, VerifyEmail::class, function (VerifyEmail $mail) use ($user) {
        $html = (string) $mail->toMail($user)->render();
        expect($html)->toContain('Caba Market')->not->toContain('Caba Business')
            ->and($mail->verificationUrl($user))->toContain('/market/verify-email?')
            ->and((new ResetPassword('jeton'))->toMail($user)->actionUrl)->toContain('/market/reset-password/jeton?');

        return true;
    });

    // Son compte attend la confirmation de l'adresse, comme tous les autres
    buyer($response['token'], 'account/orders')->assertForbidden();
    buyer($response['token'], 'account/addresses')->assertForbidden();
    $user->markEmailAsVerified();
    buyer($response['token'], 'account/orders')->assertOk()->assertJsonPath('data', []);
    // Et ne donne acces a aucun espace
    bearer($response['token'], 'GET', 'workspaces')->assertOk()->assertJsonPath('workspaces', []);
});

test('les inscriptions des acheteurs suivent l ouverture du marche, celles des commercants leur propre reglage', function () {
    $data = ['name' => 'Amina Haddad', 'email' => 'amina@example.test', 'password' => 'motdepasse123', 'password_confirmation' => 'motdepasse123', 'account' => 'customer'];
    $this->postJson('/api/v1/auth/register', $data)->assertForbidden()->assertJsonPath('error.code', 'REGISTRATION_CLOSED');
    $this->postJson('/api/v1/auth/register', [...$data, 'account' => 'admin'])->assertUnprocessable();

    openMarket();
    SystemSetting::store(['registrations_open' => false]);
    $token = $this->postJson('/api/v1/auth/register', $data)->assertCreated()['token'];
    User::where('email', 'amina@example.test')->sole()->markEmailAsVerified();

    // Un compte d'acheteur n'est pas un detour pour ouvrir un espace
    bearer($token, 'POST', 'workspaces', ['name' => 'Haddad Import'])->assertForbidden()->assertJsonPath('error.code', 'REGISTRATION_CLOSED');
    SystemSetting::store(['registrations_open' => true]);
    bearer($token, 'POST', 'workspaces', ['name' => 'Haddad Import'])->assertCreated();
    bearer($token, 'GET', 'user')->assertJsonPath('user.account', 'merchant');
});

test('un acheteur retrouve ses commandes de toutes les boutiques, et personne d autre ne les voit', function () {
    $ours = Company::create();
    $theirs = Company::create();
    openStore($ours);
    openStore($theirs, ['name' => 'Autre boutique']);
    $watch = publish($ours);
    $lamp = publish($theirs, ['title' => 'Lampe']);
    [$amina, $token] = shopper();
    [, $other] = shopper('karim@example.test');

    $first = orderAs($token, $watch)->assertCreated();
    orderAs($token, $lamp)->assertCreated();
    orderAs($other, $watch, ['contact_name' => 'Karim'])->assertCreated();
    order([wants($watch)])->assertCreated();

    $list = buyer($token, 'account/orders')->assertOk()->assertJsonPath('meta.total', 2);
    expect($list->json('data.*.store.name'))->toEqualCanonicalizing(['Belkacem Import', 'Autre boutique'])
        ->and($list->json('data.0'))->toHaveKeys(['number', 'status', 'fulfilment', 'total', 'created_at', 'payment_status', 'key', 'store', 'items_count', 'items'])->toHaveCount(10)
        ->and(array_keys($list->json('data.0.store')))->toBe(['name', 'logo'])
        ->and(array_keys($list->json('data.0.items.0')))->toBe(['title', 'image']);
    expect($list->getContent())->not->toContain($ours->workspace->id)->not->toContain('user_id');

    // La cle de la liste ouvre le suivi, et l'annulation
    $row = collect($list->json('data'))->firstWhere('number', $first->json('data.0.number'));
    buyer($token, "orders/{$row['number']}", headers: ['X-Order-Key' => $row['key']])->assertOk()->assertJsonPath('data.is_saved', true);
    buyer($token, "orders/{$row['number']}/cancel", 'POST', headers: ['X-Order-Key' => $row['key']])->assertOk()->assertJsonPath('data.status', 'cancelled');
    buyer($token, 'account/orders?group=open')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.store.name', 'Autre boutique');
    buyer($token, 'account/orders?group=done')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.number', $row['number']);
    buyer($token, 'account/orders?group=toutes')->assertUnprocessable();

    // Le marche ferme : les commandes passees restent les siennes
    openMarket(false);
    buyer($token, 'account/orders')->assertOk()->assertJsonPath('meta.total', 2);
    visitor('account/orders')->assertUnauthorized();
    $amina->update(['is_active' => false]);
    buyer($token, 'account/orders')->assertForbidden();
});

test('la base ne montre a un acheteur que ses lignes, meme sans aucun filtre', function () {
    $ours = Company::create();
    openStore($ours);
    $watch = publish($ours);
    [$amina, $token] = shopper();
    [$karim, $other] = shopper('karim@example.test');
    orderAs($token, $watch)->assertCreated();
    orderAs($other, $watch)->assertCreated();
    buyer($token, 'account/addresses', 'POST', home())->assertCreated();
    buyer($other, 'account/addresses', 'POST', home())->assertCreated();

    $as = function (?User $user, Closure $work) {
        CurrentWorkspace::enterMarket($user);
        try {
            return $work();
        } finally {
            CurrentWorkspace::leave();
        }
    };
    $as($amina, function () use ($amina, $karim) {
        expect(MarketOrder::pluck('user_id')->all())->toBe([$amina->id])
            ->and(DB::table('customer_addresses')->pluck('user_id')->all())->toBe([$amina->id])
            // Lecture seule sur les commandes, et rien d'autre du commercant
            ->and(DB::table('market_orders')->update(['status_reason' => 'pirate']))->toBe(0)
            ->and(DB::table('customer_addresses')->where('user_id', $karim->id)->delete())->toBe(0);
        foreach (['market_order_items', 'market_order_events', 'sales', 'customers', 'products', 'stores', 'listings', 'workspaces', 'stock_movements'] as $table) {
            expect(DB::table($table)->count())->toBe(0, $table);
        }
    });
    // Ni un visiteur, ni un commercant
    $as(null, fn () => expect(DB::table('customer_addresses')->count() + DB::table('market_orders')->count())->toBe(0));
    CurrentWorkspace::within($ours->workspace, fn () => expect(DB::table('customer_addresses')->count())->toBe(0));
    expect(fn () => DB::transaction(fn () => $as($amina, fn () => DB::table('customer_addresses')->insert([...home(), 'id' => (string) Str::uuid(), 'user_id' => $karim->id]))))
        ->toThrow(QueryException::class, 'row-level security');
});

test('une commande passee sans compte se rattache avec la cle de son lien, une seule fois', function () {
    $ours = Company::create();
    openStore($ours);
    $watch = publish($ours);
    [, $token] = shopper();
    [$karim, $other] = shopper('karim@example.test', isVerified: false);
    ['number' => $number, 'key' => $key] = order([wants($watch)])->assertCreated()->json('data.0');
    $keep = fn (string $as, string $proof) => buyer($as, "account/orders/{$number}", 'PUT', headers: ['X-Order-Key' => $proof]);

    $keep($token, str_repeat('0', 64))->assertNotFound();
    buyer($token, 'account/orders')->assertJsonPath('meta.total', 0);
    $keep($token, $key)->assertOk()->assertJsonPath('data.is_saved', true)->assertJsonPath('data.number', $number);
    $keep($token, $key)->assertOk();
    buyer($token, 'account/orders')->assertJsonPath('meta.total', 1);
    $keep($other, $key)->assertConflict()->assertJsonPath('error.code', 'ORDER_OWNED');

    // Compte tout neuf : la commande s'y rattache tout de suite, et s'y lit une fois l'adresse confirmee
    ['number' => $number, 'key' => $key] = order([wants($watch)])->assertCreated()->json('data.0');
    buyer($other, "account/orders/{$number}", 'PUT', headers: ['X-Order-Key' => $key])->assertOk();
    buyer($other, 'account/orders')->assertForbidden();
    $karim->markEmailAsVerified();
    buyer($other, 'account/orders')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.number', $number);
});

test('adresses : la premiere est l adresse habituelle, une seule a la fois', function () {
    [$amina, $token] = shopper();
    $first = buyer($token, 'account/addresses', 'POST', home(['label' => 'Maison']))->assertCreated()->assertJsonCount(1, 'data')->assertJsonPath('data.0.is_default', true)->json('data.0.id');
    expect(buyer($token, 'account/addresses')->json('data.0'))->toBe(['id' => $first, 'label' => 'Maison', 'contact_name' => 'Amina Haddad', 'contact_phone' => '0661 22 33 44', 'wilaya' => 16, 'commune' => 'Hydra', 'address' => '5 rue des Pins', 'is_default' => true]);

    buyer($token, 'account/addresses', 'POST', home(['label' => 'Bureau', 'wilaya' => 31, 'is_default' => true]))->assertCreated()
        ->assertJsonPath('data.0.label', 'Bureau')->assertJsonPath('data.1.is_default', false);
    // L'adresse habituelle le reste, tant qu'une autre ne la remplace pas
    $second = CustomerAddress::where('label', 'Bureau')->value('id');
    buyer($token, "account/addresses/{$second}", 'PUT', home(['label' => 'Atelier', 'is_default' => false]))->assertOk()->assertJsonPath('data.0.label', 'Atelier')->assertJsonPath('data.0.is_default', true);
    buyer($token, "account/addresses/{$second}", 'DELETE')->assertNoContent();
    buyer($token, 'account/addresses')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $first)->assertJsonPath('data.0.is_default', true);

    foreach ([['contact_phone' => '12'], ['contact_phone' => 'abc'], ['wilaya' => 70], ['wilaya' => null], ['address' => ''], ['contact_name' => 'A']] as $wrong) {
        buyer($token, 'account/addresses', 'POST', home($wrong))->assertUnprocessable()->assertJsonValidationErrors(array_key_first($wrong));
    }
    for ($i = 1; $i < CustomerAddress::MAX; $i++) {
        buyer($token, 'account/addresses', 'POST', home())->assertCreated();
    }
    buyer($token, 'account/addresses', 'POST', home())->assertConflict()->assertJsonPath('error.code', 'TOO_MANY_ADDRESSES');

    // Celles d'un autre n'existent pas
    [, $other] = shopper('karim@example.test');
    buyer($other, 'account/addresses')->assertJsonPath('data', []);
    buyer($other, "account/addresses/{$first}", 'PUT', home())->assertNotFound();
    buyer($other, "account/addresses/{$first}", 'DELETE')->assertNotFound();
    buyer($token, 'account/addresses/pas-un-identifiant', 'DELETE')->assertNotFound();
    expect(CustomerAddress::where('user_id', $amina->id)->count())->toBe(CustomerAddress::MAX);
});

test('un acheteur invite dans une equipe devient membre, et garde ses achats', function () {
    $ours = Company::create();
    subscribe($ours, 'pro');
    openStore($ours);
    [$amina, $token] = shopper();
    orderAs($token, publish($ours))->assertCreated();
    $ours->post('invitations', ['email' => $amina->email, 'role_id' => DB::table('roles')->where('name', 'staff')->whereNull('workspace_id')->value('id')])->assertCreated();
    $invitation = DB::table('workspace_invitations')->where('email', $amina->email)->value('token');

    bearer($token, 'POST', "invitations/{$invitation}/accept")->assertOk();
    bearer($token, 'GET', 'user')->assertJsonPath('user.account', 'merchant');
    buyer($token, 'account/orders')->assertOk()->assertJsonPath('meta.total', 1);
});

test('les e-mails de commande sont signes Caba Market', function () {
    $ours = Company::create();
    openStore($ours);
    order([wants(publish($ours))], ['contact_email' => 'amina@example.test'])->assertCreated();

    Notification::assertSentOnDemand(MarketOrderUpdate::class, function (MarketOrderUpdate $mail) {
        $message = $mail->toMail((object) []);
        expect((string) $message->render())->toContain('Caba Market')->not->toContain('Caba Business')
            ->and($message->from)->toBe([config('mail.from.address'), 'Caba Market']);

        return true;
    });
});
