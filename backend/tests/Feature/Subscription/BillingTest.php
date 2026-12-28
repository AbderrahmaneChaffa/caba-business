<?php

use App\Models\PaymentProof;
use App\Models\Plan;
use App\Models\PlatformLog;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\WorkspaceMember;
use App\Notifications\SubscriptionNotice;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

beforeEach(function () {
    Notification::fake();
    Storage::fake('private');
    // Novembre compte 30 jours : les parts de mois tombent juste
    $this->travelTo('2026-11-01 10:00:00');
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->company->workspace->update(['trial_ends_at' => now()->addDays(14)]);
    $this->plans = Plan::pluck('id', 'slug');
    $this->subscription = Subscription::factory()->create([
        'workspace_id' => $this->company->workspace->id, 'plan_id' => $this->plans['starter'],
        'status' => 'trial', 'amount' => 0, 'trial_ends_at' => now()->addDays(14), 'ends_at' => now()->addDays(14),
    ]);
    // Le jeton d'administration expire au bout de quelques heures : un nouveau a chaque appel
    [$this->admin] = superAdmin();
    $this->as = fn (string $method, string $path, array $data = []) => bearer($this->admin->createToken('t', ['*', 'two-factor'])->plainTextToken, $method, "admin/{$path}", $data);
    $this->proof = fn (string $payment) => $this->company->post("payments/{$payment}/proof", ['file' => UploadedFile::fake()->image('virement.jpg', 400, 300), 'reference' => 'VIR-1', 'paid_on' => now()->toDateString()]);
    /** Demande, justificatif, validation. */
    $this->buy = function (string $plan, string $cycle = 'monthly') {
        $payment = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans[$plan], 'billing_cycle' => $cycle])->assertCreated()->json('data');
        if ((float) $payment['amount'] > 0) {
            ($this->proof)($payment['id'])->assertCreated();
            ($this->as)('PUT', "payments/{$payment['id']}/approve", ['received_amount' => bcadd($payment['amount'], '0', 2)])->assertOk();
        }

        return $payment;
    };
    $this->alone = fn () => WorkspaceMember::where('workspace_id', $this->company->workspace->id)->where('user_id', '<>', $this->company->members['owner']->id)->update(['status' => 'inactive']);
});

test('de l essai a une offre payee : montant du serveur, justificatif, validation', function () {
    ($this->as)('PUT', 'settings', ['registrations_open' => true, 'support_email' => null, 'support_phone' => null, 'transfer_holder' => 'Caba SARL', 'transfer_account' => '007 99999 0000000000 00'])->assertOk();
    // Publier les reglages ne publie pas le compte bancaire
    expect(bearer('', 'GET', 'platform')->assertOk()->json('data'))->toHaveKeys(['registrations_open', 'support_email', 'support_phone', 'features'])->toHaveCount(4);

    $state = $this->company->get('subscription')->assertOk()
        ->assertJsonPath('data.status', 'trial')->assertJsonPath('data.usage.users', ['used' => 5, 'maximum' => 3])
        ->assertJsonPath('data.transfer.account', '007 99999 0000000000 00')->json('data');
    $pro = collect($state['plans'])->firstWhere('slug', 'pro');
    expect($pro['quotes']['monthly'])->toMatchArray(['immediate' => true, 'price' => '1990.000000', 'credit' => '0.000000', 'amount' => '1990.000000'])
        // Un mois, plus les quatorze jours d'essai restants
        ->and($pro['quotes']['monthly']['ends_at'])->toStartWith('2026-12-15')
        ->and(collect($state['plans'])->firstWhere('slug', 'starter')['excess_users'])->toBe(2);
    $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['starter']])->assertStatus(400)->assertJsonPath('error.code', 'PLAN_TOO_SMALL')->assertJsonPath('error.used', 5);

    $payment = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro'], 'amount' => 1, 'price' => 1])->assertCreated()
        ->assertJsonPath('data.amount', '1990.000000')->assertJsonPath('data.status', 'awaiting_proof')->assertJsonPath('data.from_plan.slug', 'starter')->json('data');
    // Changer d'avis avant d'avoir paye remplace la demande
    $yearly = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro'], 'billing_cycle' => 'yearly'])->assertCreated()->assertJsonPath('data.amount', '19900.000000')->json('data');
    expect(PaymentProof::withoutGlobalScopes()->findOrFail($payment['id'])->status)->toBe('cancelled');

    $this->company->post("payments/{$yearly['id']}/proof", ['file' => UploadedFile::fake()->create('faux.jpg', 10, 'text/html')])->assertStatus(422);
    ($this->proof)($yearly['id'])->assertCreated()->assertJsonPath('data.status', 'in_review')->assertJsonMissingPath('data.file_path');
    $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['business']])->assertStatus(409)->assertJsonPath('error.code', 'PAYMENT_IN_REVIEW');
    expect($this->company->get("payments/{$yearly['id']}/proof")->assertOk()->headers->get('Content-Type'))->toBe('image/jpeg');

    ($this->as)('GET', 'overview')->assertJsonPath('data.subscriptions.payments_waiting', 1)->assertJsonPath('data.subscriptions.received_month', '0.00');
    ($this->as)('GET', 'payments?status=in_review')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.workspace.name', $this->company->workspace->name);
    expect(($this->as)('GET', "payments/{$yearly['id']}/proof")->assertOk()->headers->get('X-Content-Type-Options'))->toBe('nosniff');
    ($this->as)('PUT', "payments/{$yearly['id']}/approve", ['received_amount' => '19900.00'])->assertOk()->assertJsonPath('data.status', 'approved');
    ($this->as)('PUT', "payments/{$yearly['id']}/approve", ['received_amount' => '19900.00'])->assertStatus(409);
    ($this->as)('PUT', "payments/{$yearly['id']}/reject", ['reason' => 'trop tard'])->assertStatus(409);

    $this->company->get('subscription')->assertJsonPath('data.status', 'active')->assertJsonPath('data.plan.slug', 'pro')->assertJsonPath('data.amount', '19900.000000')
        ->assertJsonPath('data.ends_at', '2027-11-15T09:00:00.000000Z')->assertJsonPath('data.payment', null)->assertJsonPath('data.usage.users.maximum', 10);
    expect($this->company->workspace->refresh()->status)->toBe('active')->and($this->company->workspace->trial_ends_at)->toBeNull();
    ($this->as)('GET', 'payments/revenue')->assertOk()->assertJsonPath('data.months.11', ['month' => '2026-11', 'total' => '19900.00', 'payments' => 1])->assertJsonPath('data.months.10.total', '0.00')
        ->assertJsonPath('data.by_plan.0', ['name' => 'Pro', 'total' => '19900.00', 'payments' => 1])->assertJsonPath('data.waiting', 0);
    Notification::assertSentTo($this->company->members['owner'], SubscriptionNotice::class, fn ($notice) => $notice->kind === 'payment_approved' && str_contains($notice->toMail($this->company->members['owner'])->render(), '2027'));
    expect(PlatformLog::where('event', 'payment_approved')->sole())->user_id->toBe($this->admin->id)->workspace_id->toBe($this->company->workspace->id);
    // Le journal de l'espace le raconte aussi, avec le numero du paiement et le nom de l'offre
    expect(collect($this->company->get('activity?per_page=100')->assertOk()->json('data'))->whereIn('type', ['subscription', 'subscriptionPayment'])->pluck('label', 'type')->all())
        ->toHaveKey('subscription', 'Pro')->toHaveKey('subscriptionPayment');
});

test('une offre plus chere commence tout de suite, jours payes deduits une seule fois', function () {
    ($this->alone)();
    $this->company->workspace->update(['status' => 'active', 'trial_ends_at' => null]);
    $this->subscription->update(['status' => 'active', 'plan_id' => $this->plans['free'], 'trial_ends_at' => null, 'ends_at' => null]);
    ($this->buy)('starter');
    expect($this->subscription->refresh())->amount->toBe('990.000000')->and($this->subscription->ends_at->toDateString())->toBe('2026-12-01');

    $this->travel(10)->days();
    // 20 jours sur 30 a 990 DA
    $payment = ($this->buy)('pro', 'yearly');
    expect($payment)->credit->toBe('660.000000')->amount->toBe('19240.000000')
        ->and($this->subscription->refresh()->ends_at->toDateString())->toBe('2027-11-11');

    // Vers Business : seul Pro compte encore, au prix de sa periode entiere
    $this->travel(73)->days();
    $quote = collect($this->company->get('subscription')->json('data.plans'))->firstWhere('slug', 'business')['quotes']['yearly'];
    expect($quote)->credit->toBe('15920.000000')->amount->toBe('23980.000000');
    ($this->as)('GET', 'payments/revenue')->assertJsonPath('data.total', '20230.00');
});

test('un trop-paye allonge la periode au lieu d etre perdu', function () {
    ($this->alone)();
    $this->subscription->update(['status' => 'expired', 'ends_at' => now()->subDay()]);
    ($this->buy)('starter', 'yearly');
    $this->travel(73)->days();

    // Il reste 7 920 DA sur 9 900, pour une offre a 1 990 DA par mois
    $payment = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro'], 'billing_cycle' => 'monthly'])->assertCreated()
        ->assertJsonPath('data.credit', '7920.000000')->assertJsonPath('data.amount', '0.000000')->assertJsonPath('data.status', 'approved')->json('data');
    $days = now()->diffInDays($payment['period_ends_at']);
    expect($days)->toBeGreaterThan(31 * 3.97)->toBeLessThan(31 * 3.99)
        ->and($this->subscription->refresh()->plan_id)->toBe($this->plans['pro'])->and($this->subscription->amount)->toBe('1990.000000');
});

test('renouveler avant la fin prolonge ; la periode suivante s ouvre d elle meme', function () {
    ($this->buy)('pro');
    $end = $this->subscription->refresh()->ends_at;
    $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['free']])->assertStatus(400);
    $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['pro'], 'billing_cycle' => 'yearly'])->assertOk()
        ->assertJsonPath('data.next.billing_cycle', 'yearly')->assertJsonPath('data.next.paid', false);

    // Sans rien preciser, le paiement porte sur la suite choisie
    $payment = $this->company->post('payments', [])->assertCreated()->assertJsonPath('data.amount', '19900.000000')->json('data');
    ($this->as)('PUT', "payments/{$payment['id']}/approve", ['received_amount' => '19900'])->assertStatus(422)->assertJsonPath('error.code', 'PROOF_REQUIRED');
    ($this->as)('PUT', "payments/{$payment['id']}/approve", ['received_amount' => '19900', 'note' => 'Espèces reçues au bureau'])->assertOk();

    $this->company->get('subscription')->assertJsonPath('data.billing_cycle', 'monthly')->assertJsonPath('data.next.paid', true)
        ->assertJsonPath('data.next.starts_at', $end->toJSON())->assertJsonPath('data.paid_until', $end->addYear()->toJSON());
    $this->travelTo($end->addHour());
    $this->company->get('subscription')->assertJsonPath('data.billing_cycle', 'yearly')->assertJsonPath('data.status', 'active')->assertJsonPath('data.next', null)->assertJsonPath('data.ends_at', $end->addYear()->toJSON());
});

test('une periode finie laisse sept jours, puis tout se lit mais rien ne s enregistre', function () {
    ($this->buy)('pro');
    $supplier = $this->company->post('suppliers', ['name' => 'Yiwu Trading'])->assertCreated()->json('data.id');
    $end = $this->subscription->refresh()->ends_at;

    $this->travelTo($end->addDays(6));
    $this->company->post('suppliers', ['name' => 'Pendant le délai'])->assertCreated();
    $this->company->get('subscription')->assertJsonPath('data.access', 'full')->assertJsonPath('data.grace_ends_at', $end->addDays(7)->toJSON());

    $this->travelTo($end->addDays(7)->addMinute());
    $this->company->get('suppliers')->assertOk()->assertJsonCount(2, 'data');
    $this->company->get("suppliers/{$supplier}")->assertOk();
    expect($this->company->get('reports/export')->assertOk()->headers->get('Content-Type'))->toContain('spreadsheet');
    $this->company->post('suppliers', ['name' => 'Trop tard'])->assertForbidden()->assertJsonPath('error.code', 'SUBSCRIPTION_EXPIRED');
    $this->company->put("suppliers/{$supplier}", ['name' => 'Modifié'])->assertForbidden();
    $this->company->delete("suppliers/{$supplier}")->assertForbidden();
    expect($this->subscription->refresh()->status)->toBe('past_due');
    Notification::assertSentToTimes($this->company->members['owner'], SubscriptionNotice::class, 2);

    // L'interface ne propose plus que la lecture, l'export et le paiement
    $listed = $this->actingAs($this->company->members['owner'])->getJson('/api/v1/workspaces')->json('workspaces.0');
    expect($listed['access'])->toBe('read_only')->and($listed['permissions'])->toContain('view_suppliers', 'export_reports', 'manage_subscription')->not->toContain('create_suppliers', 'edit_suppliers', 'approve_expenses');

    // Payer rouvre l'espace le jour de la validation : le retard n'est pas facture
    ($this->buy)('pro');
    $this->company->put("suppliers/{$supplier}", ['name' => 'Yiwu Trading 2'])->assertOk();
    expect($this->subscription->refresh()->starts_at->toDateString())->toBe(now()->toDateString());
});

test('un essai fini ferme toutes les ecritures et aucune lecture', function () {
    $this->travel(15)->days();
    $role = Role::where('name', 'staff')->whereNull('workspace_id')->sole()->id;
    // « notifications » : marquer les siennes comme lues ne change rien a l'activite de l'espace
    $open = ['subscription', 'payments', 'switch', 'members', 'invitations', 'support-accesses', 'notifications'];
    $checked = ['read' => 0, 'write' => 0];

    foreach (Route::getRoutes() as $route) {
        if (!str_starts_with($route->uri(), 'api/v1/workspaces/{workspace}/')) {
            continue;
        }
        // Un role est cherche avant tout controle, et une image n'a que deux emplacements : il en faut de vrais
        $path = strtr(Str::after($route->uri(), '{workspace}/'), ['{role}' => $role, '{place}' => 'logo']);
        $path = preg_replace('/\{\w+\??\}/', (string) Str::uuid(), $path);
        $method = $route->methods()[0];
        if ($method !== 'GET' && Str::startsWith($path, $open)) {
            continue;
        }
        Cache::flush();
        $code = $this->company->call($method, $path);
        $code = $code->headers->get('Content-Type') === 'application/json' ? $code->json('error.code') : null;
        $method === 'GET' ? expect($code)->not->toBe('TRIAL_EXPIRED', "{$method} {$path}") : expect($code)->toBe('TRIAL_EXPIRED', "{$method} {$path}");
        $checked[$method === 'GET' ? 'read' : 'write']++;
    }
    expect($checked['read'])->toBeGreaterThan(50)->and($checked['write'])->toBeGreaterThan(60)
        ->and($this->subscription->refresh()->status)->toBe('expired');
    $this->company->put('', ['name' => 'Renommé'])->assertForbidden()->assertJsonPath('error.code', 'TRIAL_EXPIRED');
});

test('un essai fini peut continuer avec l offre gratuite et ses limites', function () {
    $this->travel(15)->days();
    $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['free']])->assertStatus(400)->assertJsonPath('error.maximum', 1);
    // Retirer des personnes reste possible, sinon l'offre serait hors d'atteinte
    foreach ($this->company->get('members')->json('members') as $member) {
        $member['user']['id'] === $this->company->members['owner']->id || $this->company->delete("members/{$member['id']}")->assertOk();
    }
    $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['free']])->assertOk()->assertJsonPath('data.access', 'full')->assertJsonPath('data.ends_at', null)->assertJsonPath('data.plan.slug', 'free');
    $this->company->post('suppliers', ['name' => 'De retour'])->assertCreated();
    $this->company->post('currency-exchanges', [])->assertForbidden()->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');

    // Une offre gratuite n'a pas de fin
    $this->travel(2)->years();
    $this->company->post('suppliers', ['name' => 'Toujours là'])->assertCreated();
});

test('arreter son abonnement passe a l offre gratuite a la fin de la periode, sauf regret', function () {
    ($this->alone)();
    ($this->buy)('pro');
    $end = $this->subscription->refresh()->ends_at;
    $stop = fn () => $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['free']])->assertOk()->assertJsonPath('data.plan.slug', 'pro')->assertJsonPath('data.next.plan.slug', 'free');
    $stop();
    $this->company->post('subscription/reactivate', [])->assertOk()->assertJsonPath('data.next', null);
    $stop();
    $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['business']])->assertStatus(409);

    $this->travelTo($end->addMinute());
    $this->artisan('subscriptions:advance')->assertSuccessful();
    expect($this->subscription->refresh())->plan_id->toBe($this->plans['free'])->status->toBe('active')->ends_at->toBeNull();
});

test('un justificatif refuse se remplace, un paiement annule ne s accepte plus', function () {
    $payment = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro']])->json('data');
    ($this->proof)($payment['id'])->assertCreated();
    ($this->as)('PUT', "payments/{$payment['id']}/reject", [])->assertStatus(422);
    ($this->as)('PUT', "payments/{$payment['id']}/reject", ['reason' => 'Montant illisible'])->assertOk()->assertJsonPath('data.status', 'rejected');
    $this->company->get('subscription')->assertJsonPath('data.payment.status', 'rejected')->assertJsonPath('data.payment.rejection_reason', 'Montant illisible')->assertJsonPath('data.status', 'trial');
    Notification::assertSentTo($this->company->members['owner'], SubscriptionNotice::class, fn ($notice) => $notice->kind === 'payment_rejected');

    ($this->proof)($payment['id'])->assertCreated()->assertJsonPath('data.status', 'in_review');
    // Le fichier refuse reste conserve
    expect(Storage::disk('private')->allFiles("workspaces/{$this->company->workspace->id}/payments"))->toHaveCount(2);
    $this->company->delete("payments/{$payment['id']}")->assertNoContent();
    ($this->as)('PUT', "payments/{$payment['id']}/approve", ['received_amount' => '1990'])->assertStatus(409);
    ($this->proof)($payment['id'])->assertStatus(409);
    $this->company->get('payments')->assertOk()->assertJsonPath('data.0.status', 'cancelled');
});

test('chaque role a ses droits, et un autre espace n atteint aucun paiement', function () {
    $payment = $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro']])->json('data.id');
    ($this->proof)($payment)->assertCreated();
    foreach (['admin' => true, 'manager' => true, 'staff' => false, 'accountant' => false] as $role => $reads) {
        foreach (['subscription', 'payments', "payments/{$payment}/proof"] as $path) {
            expect($this->company->get($path, $role)->getStatusCode())->toBe($reads ? 200 : 403, "{$role} {$path}");
        }
        $this->company->post('subscription/upgrade', ['plan_id' => $this->plans['pro']], $role)->assertForbidden();
        $this->company->post('subscription/downgrade', ['plan_id' => $this->plans['free']], $role)->assertForbidden();
        $this->company->post('subscription/reactivate', [], $role)->assertForbidden();
        $this->company->post('payments', [], $role)->assertForbidden();
        $this->company->post("payments/{$payment}/proof", [], $role)->assertForbidden();
        $this->company->delete("payments/{$payment}", $role)->assertForbidden();
    }

    $stranger = Company::create();
    $stranger->get("payments/{$payment}/proof")->assertNotFound();
    $stranger->post("payments/{$payment}/proof", ['file' => UploadedFile::fake()->image('x.jpg')])->assertNotFound();
    $stranger->delete("payments/{$payment}")->assertNotFound();
    $stranger->get('payments')->assertOk()->assertJsonCount(0, 'data');
    // Un proprietaire n'est pas l'administration
    $token = $this->company->members['owner']->createToken('t')->plainTextToken;
    bearer($token, 'PUT', "admin/payments/{$payment}/approve", ['received_amount' => '1990'])->assertForbidden();
});

test('les rappels partent une fois par echeance, et pas aux comptes de demonstration', function () {
    $owner = $this->company->members['owner'];
    $run = fn () => $this->artisan('subscriptions:advance')->assertSuccessful();
    $run();
    Notification::assertNothingSentTo($owner);

    $this->travel(12)->days();
    $run();
    $run();
    Notification::assertSentToTimes($owner, SubscriptionNotice::class, 1);
    $this->travel(3)->days();
    $run();
    $run();
    Notification::assertSentToTimes($owner, SubscriptionNotice::class, 2);
    Notification::assertSentTo($owner, SubscriptionNotice::class, fn ($notice) => $notice->kind === 'trial_ended');

    ($this->buy)('pro');
    $owner->update(['email' => 'essai@demo.caba.test']);
    $this->travelTo($this->subscription->refresh()->ends_at->subDays(2));
    $run();
    Notification::assertSentToTimes($owner, SubscriptionNotice::class, 3); // la validation, pas le rappel
});

test('les e-mails d abonnement existent dans les trois langues', function (string $kind) {
    foreach (['fr', 'ar', 'en'] as $language) {
        app()->setLocale($language);
        $mail = (new SubscriptionNotice($this->company->workspace, $kind, ['date' => now(), 'plan' => 'Pro', 'reason' => 'Illisible']))->toMail($this->company->members['owner']);
        $text = $mail->subject . ' ' . implode(' ', $mail->introLines);
        expect($text)->not->toContain('mail.subscription')->not->toMatch('/:(workspace|date|plan|days|reason)/')->toContain($this->company->workspace->name);
    }
})->with(['trial_ending', 'trial_ended', 'ending', 'past_due', 'payment_approved', 'payment_rejected']);

test('un abonnement resilie par l administration ferme l espace', function () {
    ($this->as)('PUT', "subscriptions/{$this->subscription->id}", ['plan_id' => $this->plans['starter'], 'status' => 'cancelled', 'billing_cycle' => 'monthly', 'reason' => 'Usage frauduleux'])->assertOk();
    $this->company->get('suppliers')->assertForbidden()->assertJsonPath('error.code', 'WORKSPACE_INACTIVE');
});
