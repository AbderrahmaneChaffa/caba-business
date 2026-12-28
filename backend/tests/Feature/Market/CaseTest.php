<?php

use App\Models\MarketCase;
use App\Models\MarketOrder;
use App\Models\Notice;
use App\Models\Sale;
use App\Notifications\MarketOrderUpdate;
use App\Support\CurrentWorkspace;
use Illuminate\Database\QueryException;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

beforeEach(function () {
    Notification::fake();
    Storage::fake('media');
    $this->ours = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->theirs = Company::create('admin');
    $this->store = openStore($this->ours);
    $this->listing = publish($this->ours);
    [$this->admin, $token] = superAdmin();
    $this->as = fn (string $method, string $path, array $data = []) => bearer($token, $method, "admin/market/{$path}", $data);

    // Commande acceptee, et ce que son acheteur peut en faire
    $this->placed = order([wants($this->listing)], ['contact_email' => 'amina@example.com']);
    $this->order = receivedOrder($this->ours, $this->placed);
    $this->buyer = function (string $action = '', array $data = []) {
        ['number' => $number, 'key' => $key] = $this->placed->json('data.0');

        return visitor("orders/{$number}{$action}", $action ? 'POST' : 'GET', $data, ['X-Order-Key' => $key]);
    };
    $this->claim = fn (array $data = []) => ($this->buyer)('/claim', ['reason' => 'damaged', 'message' => 'Le verre est casse.', ...$data]);
});

/** Nombre de dossiers, sans passer par l'application. */
function cases(string $kind): int
{
    return CurrentWorkspace::everywhere(fn () => DB::table('market_cases')->where('kind', $kind)->count());
}

test('une reclamation porte sur une commande acceptee, une seule a la fois, trois au plus', function () {
    ($this->buyer)()->assertJsonPath('data.can_claim', false)->assertJsonPath('data.claim', null);
    ($this->claim)()->assertStatus(409)->assertJsonPath('error.code', 'CLAIM_NOT_POSSIBLE');

    setOrder($this->ours, $this->order['id'], 'confirmed')->assertOk();
    ($this->buyer)()->assertJsonPath('data.can_claim', true);
    ($this->claim)(['reason' => 'inconnu'])->assertJsonValidationErrors('reason');
    ($this->claim)(['message' => ''])->assertJsonValidationErrors('message');
    ($this->claim)()->assertCreated()->assertJsonPath('data.can_claim', false)
        ->assertJsonPath('data.claim.reason', 'damaged')->assertJsonPath('data.claim.status', 'open')
        ->assertJsonPath('data.claim.messages.0.author', 'buyer')->assertJsonPath('data.claim.messages.0.body', 'Le verre est casse.');
    ($this->claim)()->assertStatus(409);

    foreach ([2, 3] as $number) {
        ($this->buyer)('/claim/settle')->assertOk()->assertJsonPath('data.claim.closed_by', 'buyer')->assertJsonPath('data.claim.status', 'resolved');
        ($this->claim)(['message' => "Essai {$number}"])->assertCreated();
    }
    ($this->buyer)('/claim/settle')->assertOk()->assertJsonPath('data.can_claim', false);
    ($this->claim)()->assertStatus(409);
    expect(cases('claim'))->toBe(3);
});

test('sans la cle de la commande, personne n ouvre ni ne lit sa reclamation', function () {
    setOrder($this->ours, $this->order['id'], 'confirmed')->assertOk();
    ($this->claim)()->assertCreated();
    $number = $this->order['number'];

    foreach (['', '/claim', '/claim/messages', '/claim/settle'] as $action) {
        visitor("orders/{$number}{$action}", $action ? 'POST' : 'GET', ['reason' => 'other', 'message' => 'Je lis'], ['X-Order-Key' => str_repeat('0', 64)])->assertNotFound();
    }
    // La boutique d'a cote non plus, meme avec l'identifiant exact
    $this->theirs->get("store/orders/{$this->order['id']}")->assertNotFound();
    $this->theirs->post("store/orders/{$this->order['id']}/claim/messages", ['message' => 'Bonjour'])->assertNotFound();
    CurrentWorkspace::within($this->theirs->workspace, fn () => expect(DB::table('market_cases')->count())->toBe(0)->and(DB::table('market_case_messages')->count())->toBe(0));
});

test('acheteur, boutique et administration se repondent, et chacun est prevenu', function () {
    setOrder($this->ours, $this->order['id'], 'confirmed')->assertOk();
    ($this->claim)()->assertCreated();
    $notices = fn () => CurrentWorkspace::everywhere(fn () => Notice::withoutGlobalScope('workspace')->where('type', 'market_claim')->where('user_id', $this->ours->members['staff']->id)->orderBy('created_at')->pluck('data'));
    expect($notices()->all())->toEqual([['order_id' => $this->order['id'], 'number' => $this->order['number'], 'action' => 'opened']]);

    // Le comptable lit la commande, sans repondre pour la boutique
    $this->ours->get("store/orders/{$this->order['id']}", 'accountant')->assertOk()->assertJsonPath('data.claim.reason', 'damaged');
    $this->ours->post("store/orders/{$this->order['id']}/claim/messages", ['message' => 'Non'], 'accountant')->assertForbidden();
    $this->ours->get('store/orders?group=claims')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.has_open_claim', true)->assertJsonPath('counts.claims', 1);

    $this->ours->post("store/orders/{$this->order['id']}/claim/messages", ['message' => 'Nous l\'echangeons.'], 'staff')->assertOk()->assertJsonPath('data.claim.messages.1.author', 'merchant');
    ($this->buyer)('/claim/messages', ['message' => 'Merci, quand ?'])->assertOk()->assertJsonCount(3, 'data.claim.messages');
    $case = ($this->as)('GET', 'cases?kind=claim')->assertOk()->assertJsonPath('data.0.is_answered', true)->json('data.0.id');
    ($this->as)('POST', "cases/{$case}/messages", ['message' => 'Sous trois jours ?'])->assertOk()->assertJsonPath('data.messages.3.author', 'platform');
    ($this->as)('PUT', "cases/{$case}/status", ['status' => 'resolved', 'reason' => 'Echange convenu.'])->assertOk();

    // Aucun nom d'employe ni de moderateur dans ce que lit l'acheteur
    $page = ($this->buyer)()->assertJsonPath('data.claim.decision', 'Echange convenu.')->assertJsonPath('data.claim.closed_by', 'platform');
    expect($page->getContent())->not->toContain($this->ours->members['staff']->name)->not->toContain($this->admin->name)
        ->and($notices()->pluck('action')->all())->toEqualCanonicalizing(['opened', 'message', 'platform', 'closed']);
    ($this->buyer)('/claim/messages', ['message' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'CASE_CLOSED');
    $this->ours->post("store/orders/{$this->order['id']}/claim/messages", ['message' => 'Encore'])->assertStatus(409);

    // L'acheteur est prevenu des reponses, jamais de ce qu'il a ecrit lui-meme
    $kinds = [];
    Notification::assertSentTo(new AnonymousNotifiable, MarketOrderUpdate::class, function (MarketOrderUpdate $mail) use (&$kinds) {
        $kinds[] = $mail->kind;

        return true;
    });
    expect(array_values(array_filter($kinds, fn (string $kind) => str_starts_with($kind, 'claim'))))->toBe(['claim_reply', 'claim_reply', 'claim_closed']);
});

test('une reclamation ne touche ni a la vente, ni au stock, ni a l etat de la commande', function () {
    setOrder($this->ours, $this->order['id'], 'delivered')->assertStatus(409);
    foreach (['confirmed', 'delivered'] as $status) {
        setOrder($this->ours, $this->order['id'], $status)->assertOk();
    }
    $state = fn () => CurrentWorkspace::within($this->ours->workspace, fn () => [
        MarketOrder::sole()->only(['status', 'total']), Sale::sole()->only(['status', 'total_amount', 'paid_amount']), DB::table('stock_movements')->count(),
    ]);
    $before = $state();
    ($this->claim)(['reason' => 'refund'])->assertCreated();
    $case = ($this->as)('GET', 'cases')->json('data.0.id');
    ($this->as)('PUT', "cases/{$case}/status", ['status' => 'dismissed', 'reason' => 'Usure normale.'])->assertOk();
    expect($state())->toEqual($before);
});

test('un signalement n est lu que par l administration : la base le cache a la boutique', function () {
    visitor('reports', 'POST', ['listing' => $this->listing['slug'], 'reason' => 'counterfeit', 'message' => 'Fausse marque'])->assertNoContent();
    visitor('reports', 'POST', ['store' => $this->store->slug, 'reason' => 'scam'])->assertNoContent();
    expect(cases('report'))->toBe(2);

    CurrentWorkspace::within($this->ours->workspace, fn () => expect(DB::table('market_cases')->count())->toBe(0));
    expect(CurrentWorkspace::everywhere(fn () => Notice::withoutGlobalScope('workspace')->where('type', 'market_claim')->count()))->toBe(0);
    $list = ($this->as)('GET', 'cases?kind=report')->assertOk()->assertJsonCount(2, 'data');
    expect(collect($list->json('data'))->pluck('subject')->sort()->values()->all())->toBe(['Belkacem Import', 'Montre classique']);
    ($this->as)('GET', "listings/{$this->listing['id']}")->assertOk()->assertJsonPath('data.open_reports_count', 1)->assertJsonPath('data.cases.0.reason', 'counterfeit');
    ($this->as)('GET', 'listings?reported=1')->assertOk()->assertJsonCount(1, 'data');

    // Un signalement n'a pas d'interlocuteur
    $case = $list->json('data.0.id');
    ($this->as)('POST', "cases/{$case}/messages", ['message' => 'Bonjour'])->assertNotFound();
    ($this->as)('PUT', "cases/{$case}/status", ['status' => 'dismissed', 'reason' => 'Rien a redire'])->assertOk()->assertJsonPath('data.status', 'dismissed');
});

test('on ne signale que ce qui est visible, et un robot ne remplit pas la table', function () {
    visitor('reports', 'POST', ['reason' => 'scam'])->assertJsonValidationErrors(['listing', 'store']);
    visitor('reports', 'POST', ['listing' => $this->listing['slug'], 'reason' => 'other'])->assertJsonValidationErrors('message');
    visitor('reports', 'POST', ['listing' => $this->listing['slug'], 'store' => $this->store->slug, 'reason' => 'scam'])->assertUnprocessable();
    $this->ours->put("store/listings/{$this->listing['id']}/status", ['action' => 'pause'])->assertOk();
    visitor('reports', 'POST', ['listing' => $this->listing['slug'], 'reason' => 'scam'])->assertNotFound();

    Cache::flush();
    for ($i = 0; $i < 5; $i++) {
        visitor('reports', 'POST', ['store' => $this->store->slug, 'reason' => 'scam'])->assertNoContent();
    }
    visitor('reports', 'POST', ['store' => $this->store->slug, 'reason' => 'scam'])->assertTooManyRequests();
    for ($i = 0; $i < 20; $i++) {
        Cache::flush();
        visitor('reports', 'POST', ['store' => $this->store->slug, 'reason' => 'scam'])->assertNoContent();
    }
    expect(cases('report'))->toBe(20);
});

test('la base refuse deux reclamations ouvertes et un dossier rattache a un autre espace', function () {
    setOrder($this->ours, $this->order['id'], 'confirmed')->assertOk();
    ($this->claim)()->assertCreated();
    $row = CurrentWorkspace::everywhere(fn () => (array) DB::table('market_cases')->first());
    $insert = fn (array $change) => fn () => DB::transaction(fn () => CurrentWorkspace::everywhere(fn () => DB::table('market_cases')->insert([...$row, 'id' => (string) Str::uuid(), ...$change])));

    expect($insert([]))->toThrow(QueryException::class)
        ->and($insert(['workspace_id' => $this->theirs->workspace->id, 'status' => 'resolved', 'closed_by' => 'buyer', 'closed_at' => now()]))->toThrow(QueryException::class)
        ->and($insert(['status' => 'resolved']))->toThrow(QueryException::class)
        ->and(MarketCase::PER_ORDER)->toBe(3);
});
