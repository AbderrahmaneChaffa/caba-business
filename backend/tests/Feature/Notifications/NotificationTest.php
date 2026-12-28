<?php

use App\Models\Notice;
use App\Models\Purchase;
use App\Models\Subscription;
use App\Models\WorkspaceMember;
use App\Notifications\DailySummary;
use App\Services\DailyAlerts;
use App\Services\Notifier;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

require_once __DIR__ . '/../Catalog/helpers.php';
require_once __DIR__ . '/../Inventory/helpers.php';
require_once __DIR__ . '/../Sales/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

beforeEach(function () {
    Notification::fake();
    $this->travelTo('2026-12-28 10:00:00');
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    subscribe($this->company, 'pro');
});

/** Types recus par un membre, du plus recent au plus ancien. */
function received(Company $company, string $role): array
{
    return $company->get('notifications', $role)->assertOk()->json('data.*.type');
}

/** Verification du matin, comme la lance le planificateur. */
function morning(string $at): void
{
    test()->travelTo($at);
    test()->artisan('notifications:daily')->assertSuccessful();
}

test('une depense a approuver previent ceux qui approuvent, puis son auteur apprend la decision', function () {
    $data = expense($this->company, ['amount' => '12000'], 'staff')->assertCreated()->assertJsonPath('data.status', 'submitted')->json('data');

    foreach (['owner', 'admin', 'accountant'] as $role) {
        $this->company->get('notifications', $role)->assertOk()->assertJsonPath('unread', 1)
            ->assertJsonPath('data.0.type', 'expense_submitted')
            ->assertJsonPath('data.0.data', ['by' => $this->company->members['staff']->name, 'code' => $data['code'], 'amount' => '12000.000000', 'currency' => 'DZD', 'expense_id' => $data['id']]);
    }
    expect(received($this->company, 'manager'))->toBe([])->and(received($this->company, 'staff'))->toBe([]);

    // Corriger une depense encore en attente ne previent pas une seconde fois
    $this->company->put("expenses/{$data['id']}", ['amount' => '13000'], 'staff')->assertOk();
    expect(received($this->company, 'owner'))->toBe(['expense_submitted']);

    $this->company->put("expenses/{$data['id']}/reject", ['reason' => 'Recu illisible'], 'accountant')->assertOk();
    $this->company->get('notifications', 'staff')->assertJsonPath('data.0.type', 'expense_decided')
        ->assertJsonPath('data.0.data.decision', 'rejected')->assertJsonPath('data.0.data.reason', 'Recu illisible')
        ->assertJsonPath('data.0.data.by', $this->company->members['accountant']->name);
    $this->company->put("expenses/{$data['id']}/approve", [], 'owner')->assertOk();
    expect(received($this->company, 'staff'))->toBe(['expense_decided', 'expense_decided'])
        ->and(received($this->company, 'admin'))->toBe(['expense_submitted']);

    // Personne n'est prevenu de ce qu'il fait lui-meme
    expense($this->company, [], 'owner')->assertCreated();
    expect(received($this->company, 'owner'))->toBe(['expense_submitted']);
});

test('chacun lit les siennes : ni celles d\'un collegue, ni celles d\'un autre espace', function () {
    $other = Company::create('staff');
    subscribe($other, 'pro');
    expense($this->company, [], 'staff')->assertCreated();
    $mine = $this->company->get('notifications', 'owner')->json('data.0.id');

    $this->company->put("notifications/{$mine}/read", [], 'admin')->assertNotFound();
    $this->company->put("notifications/{$mine}/read", [], 'staff')->assertNotFound();
    $other->put("notifications/{$mine}/read", [])->assertNotFound();
    $other->get('notifications')->assertOk()->assertJsonPath('data', [])->assertJsonPath('unread', 0);
    test()->actingAs($other->members['owner'])->getJson("/api/v1/workspaces/{$this->company->workspace->id}/notifications")->assertForbidden();
    expect(Notice::withoutGlobalScopes()->whereNotNull('read_at')->count())->toBe(0);

    $this->company->put("notifications/{$mine}/read", [])->assertNoContent();
    $this->company->get('notifications/count')->assertJsonPath('data.unread', 0);
    $this->company->get('notifications?unread=1')->assertJsonPath('data', []);
    $this->company->get('notifications/count', 'admin')->assertJsonPath('data.unread', 1);

    $this->company->put('notifications/read', [], 'admin')->assertNoContent();
    $this->company->get('notifications/count', 'admin')->assertJsonPath('data.unread', 0);
    $this->company->get('notifications/count', 'accountant')->assertJsonPath('data.unread', 1);
});

test('un role retire ferme aussi les notifications deja recues', function () {
    expense($this->company, ['amount' => '99000'], 'staff')->assertCreated();
    expect(received($this->company, 'accountant'))->toBe(['expense_submitted']);

    $staffRole = WorkspaceMember::where('user_id', $this->company->members['staff']->id)->value('role_id');
    WorkspaceMember::where('user_id', $this->company->members['accountant']->id)->update(['role_id' => $staffRole]);

    $this->company->get('notifications', 'accountant')->assertOk()->assertJsonPath('data', [])->assertJsonPath('unread', 0);
});

test('le matin : ventes en retard, achats attendus et stock bas, une seule fois par jour', function () {
    $product = boxedProduct($this->company, ['name' => 'Montre', 'min_stock_level' => '5']);
    stocked($this->company, $product, '10', '100');
    sale($this->company, ['customer_id' => customer($this->company, 'Karim'), 'due_date' => '2026-12-27', 'items' => [['product_id' => $product, 'quantity' => '6', 'unit_price' => '500']]])->assertCreated();
    // Pas encore due, payee, ou au comptant : rien a signaler
    sale($this->company, ['customer_id' => customer($this->company, 'Lina'), 'due_date' => '2026-12-28', 'items' => [['product_id' => $product, 'unit_price' => '500']]])->assertCreated();
    $late = ordered($this->company, boxedProduct($this->company, ['name' => 'Sac']), '5', '100', ['expected_date' => '2026-12-25']);
    ordered($this->company, boxedProduct($this->company, ['name' => 'Gant']), '5', '100', ['expected_date' => '2026-12-28']);

    morning('2026-12-28 07:30:00');
    expect(Notice::withoutGlobalScopes()->count())->toBe(0);
    morning('2026-12-28 08:05:00');

    $code = Purchase::withoutGlobalScopes()->find($late)->code;
    $facts = collect($this->company->get('notifications')->json('data'))->pluck('data', 'type');
    expect($facts->keys()->sort()->values()->all())->toBe(['late_customers', 'late_purchases', 'low_stock'])
        ->and($facts['late_customers'])->toEqual(['total' => '3000.000000', 'names' => ['Karim'], 'count' => 1, 'new' => 1])
        ->and($facts['late_purchases'])->toEqual(['names' => ["{$code} (Fournisseur)"], 'count' => 1, 'new' => 1])
        ->and($facts['low_stock'])->toEqual(['names' => ['Montre'], 'count' => 1, 'new' => 1]);

    // La liste ouverte depuis la notification montre les memes achats
    $this->company->get('purchases?status=late')->assertJsonPath('data.*.id', [$late]);

    // Selon le role : le stock et la reception pour l'employe, l'argent pour le comptable
    expect(collect(received($this->company, 'staff'))->sort()->values()->all())->toBe(['late_purchases', 'low_stock'])
        ->and(received($this->company, 'accountant'))->toBe(['late_customers']);

    morning('2026-12-28 09:05:00');
    morning('2026-12-29 08:05:00'); // rien de nouveau, sauf la vente de Lina et l'achat du 28
    expect(array_count_values(received($this->company, 'owner')))->toEqual(['late_customers' => 2, 'late_purchases' => 2, 'low_stock' => 1]);
    $this->company->get('notifications?unread=1')->assertJsonPath('unread', 5);
});

test('une alerte qui dure revient au bout d\'une semaine ; reglee puis revenue, elle est de nouveau signalee', function () {
    $product = boxedProduct($this->company, ['name' => 'Montre', 'min_stock_level' => '5']);
    stocked($this->company, $product, '4', '100');
    foreach (['28 08:05', '29 08:05', '30 08:05'] as $day) {
        morning("2026-12-{$day}:00");
    }
    expect(received($this->company, 'owner'))->toBe(['low_stock']);
    morning('2027-01-04 08:05:00');
    $this->company->get('notifications')->assertJsonPath('data.*.type', ['low_stock', 'low_stock'])->assertJsonPath('data.0.data.new', 0);

    stocked($this->company, $product, '10', '100', '2027-01-04');
    morning('2027-01-05 08:05:00');
    adjust($this->company, $product, ['quantity' => '12', 'adjustment_date' => '2027-01-05'])->assertCreated();
    morning('2027-01-06 08:05:00');
    expect(received($this->company, 'owner'))->toHaveCount(3);
});

test('un espace en lecture seule ou suspendu ne recoit pas d\'alerte', function () {
    boxedProduct($this->company, ['min_stock_level' => '5']);
    Subscription::where('workspace_id', $this->company->workspace->id)->update(['status' => 'past_due', 'ends_at' => now()->subMonth()]);
    morning('2026-12-28 08:05:00');
    expect(Notice::withoutGlobalScopes()->count())->toBe(0);

    // Il peut en revanche marquer les siennes comme lues
    app(Notifier::class)->tell($this->company->workspace->id, 'subscription', ['kind' => 'past_due']);
    $this->company->put('notifications/read', [])->assertNoContent();
    $this->company->get('notifications/count')->assertJsonPath('data.unread', 0);
});

test('chacun choisit ses evenements ; l\'e-mail du matin les reunit en un seul message', function () {
    $this->company->get('notifications/preferences', 'staff')->assertOk()->assertJsonPath('data', [
        ['event' => 'expense_decided', 'app' => true, 'email' => false, 'email_possible' => true],
        ['event' => 'late_purchases', 'app' => true, 'email' => false, 'email_possible' => true],
        ['event' => 'low_stock', 'app' => true, 'email' => false, 'email_possible' => true],
        // Un acheteur qui attend coute une vente : ces e-mails partent sans qu'on les ait demandes
        ['event' => 'market_claim', 'app' => true, 'email' => true, 'email_possible' => true],
        ['event' => 'market_order_cancelled', 'app' => true, 'email' => false, 'email_possible' => true],
        ['event' => 'market_order_received', 'app' => true, 'email' => true, 'email_possible' => true],
    ]);
    expect($this->company->get('notifications/preferences')->json('data.*.event'))->toHaveCount(13);
    // Un evenement que le role ne permet pas de connaitre ne se regle pas
    $this->company->put('notifications/preferences', ['preferences' => [['event' => 'late_customers', 'app' => true, 'email' => true]]], 'staff')->assertUnprocessable();

    $this->company->put('notifications/preferences', ['preferences' => [
        ['event' => 'low_stock', 'app' => false, 'email' => true],
        ['event' => 'expense_submitted', 'app' => true, 'email' => true],
        ['event' => 'subscription', 'app' => true, 'email' => true],
    ]])->assertOk()->assertJsonFragment(['event' => 'low_stock', 'app' => false, 'email' => true, 'email_possible' => true])
        // Deja annonce par son propre e-mail
        ->assertJsonFragment(['event' => 'subscription', 'app' => true, 'email' => false, 'email_possible' => false]);

    stocked($this->company, boxedProduct($this->company, ['name' => 'Montre', 'min_stock_level' => '5']), '2', '100');
    $code = expense($this->company, ['amount' => '1250.5'], 'staff')->json('data.code');
    morning('2026-12-28 11:05:00');
    morning('2026-12-28 12:05:00');

    expect(received($this->company, 'owner'))->toBe(['expense_submitted'])
        ->and(received($this->company, 'admin'))->toEqualCanonicalizing(['expense_submitted', 'low_stock']);
    Notification::assertSentTimes(DailySummary::class, 1);
    Notification::assertSentTo($this->company->members['owner'], DailySummary::class, function (DailySummary $mail) use ($code) {
        app()->setLocale('fr');
        $lines = implode("\n", $mail->toMail($this->company->members['owner'])->introLines);
        expect($lines)->toContain("Dépense à approuver : {$code}, 1\u{00A0}250,50\u{00A0}DA, saisie par {$this->company->members['staff']->name}.")
            ->toContain("Produits au seuil d'alerte ou en dessous : 1 (Montre).");

        return count($mail->notices) === 2;
    });
});

test('invitation acceptee, demande du support et abonnement previennent les bonnes personnes', function () {
    [, $token] = superAdmin();
    bearer($token, 'POST', "admin/workspaces/{$this->company->workspace->id}/support", ['reason' => 'Verifier un cout de revient'])->assertCreated();
    app(Notifier::class)->tell($this->company->workspace->id, 'subscription', ['kind' => 'trial_ending', 'date' => now()->addDays(3)]);

    $this->company->get('notifications')->assertJsonFragment(['reason' => 'Verifier un cout de revient'])->assertJsonFragment(['kind' => 'trial_ending']);
    expect(received($this->company, 'admin'))->toBe(['support_requested'])->and(received($this->company, 'manager'))->toBe([]);

    $role = DB::table('roles')->where('name', 'staff')->whereNull('workspace_id')->value('id');
    $this->company->post('invitations', ['email' => 'nouveau@example.test', 'role_id' => $role])->assertCreated();
    $user = App\Models\User::factory()->create(['email' => 'nouveau@example.test', 'email_verified_at' => now()]);
    app()->forgetInstance('current_workspace_id');
    test()->actingAs($user)->postJson('/api/v1/invitations/' . DB::table('workspace_invitations')->value('token') . '/accept')->assertSuccessful();

    $this->company->get('notifications')->assertJsonFragment(['name' => $user->name, 'role' => 'staff']);
    expect(received($this->company, 'staff'))->toBe([]);
});

test('un compte ou un membre desactive ne recoit plus rien, et les notifications anciennes s\'effacent', function () {
    $this->company->members['admin']->update(['is_active' => false]);
    WorkspaceMember::where('user_id', $this->company->members['accountant']->id)->update(['status' => 'inactive']);
    expense($this->company, [], 'staff')->assertCreated();
    expect(Notice::withoutGlobalScopes()->pluck('user_id')->all())->toBe([$this->company->members['owner']->id]);

    $this->travel(181)->days();
    $this->artisan('model:prune', ['--model' => [Notice::class]])->assertSuccessful();
    expect(Notice::withoutGlobalScopes()->count())->toBe(0);
});

test('le resume du matin a une phrase pour chaque evenement, dans les trois langues', function (string $locale) {
    app()->setLocale($locale);
    // Ce qui varie dans un evenement a sa propre phrase : decision d'une personne, ou etape
    $cases = [
        'expense_decided' => ['decision' => ['approved', 'rejected', 'cancelled']],
        'store_status' => ['action' => ['approve', 'send_back', 'suspend', 'restore']],
        'listing_status' => ['action' => ['approve', 'reject', 'remove', 'restore']],
        'market_claim' => ['action' => ['opened', 'message', 'platform', 'settled', 'closed']],
        'market_order_cancelled' => ['action' => ['customer', 'system']],
    ];
    foreach (array_diff(array_keys(Notice::EVENTS), Notice::OWN_EMAIL) as $event) {
        $field = array_key_first($cases[$event] ?? []);
        foreach ($field ? $cases[$event][$field] : [null] as $case) {
            $mail = new DailySummary($this->company->workspace, [['type' => $event, 'data' => array_filter([$field => $case, 'count' => 1])]]);
            expect(implode("\n", $mail->toMail($this->company->members['owner'])->introLines))->not->toContain('mail.summary');
        }
    }
})->with(['fr', 'en', 'ar']);
