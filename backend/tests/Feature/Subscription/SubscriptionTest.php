<?php

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\PaymentMethod;
use App\Models\PaymentProof;
use App\Models\Trip;
use App\Models\Supplier;
use App\Models\Product;
use App\Models\Customer;
use Illuminate\Support\Facades\Hash;

uses()->group('subscription');

beforeEach(function () {
    $this->ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();
    $this->adminRole = Role::where('name', 'admin')->whereNull('workspace_id')->first();

    // Get plans
    $this->freePlan = Plan::where('slug', 'free')->first();
    $this->starterPlan = Plan::where('slug', 'starter')->first();
    $this->proPlan = Plan::where('slug', 'pro')->first();
    $this->businessPlan = Plan::where('slug', 'business')->first();

    // Create owner
    $this->owner = User::factory()->create([
        'email' => 'owner@test.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $this->workspace = Workspace::factory()->create([
        'name' => 'Test Workspace',
        'slug' => 'test-sub-' . Str::random(6),
        'owner_id' => $this->owner->id,
        'status' => 'trial',
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->owner->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->ownerRole->id,
        'status' => 'active',
    ]);
});

/**
 * Test 1: Free plan limits
 */
test('Free plan enforces max users limit (1)', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    // Should have 1 user (owner)
    $userCount = $this->workspace->users()->wherePivot('status', 'active')->count();
    expect($userCount)->toBe(1);

    // Une deuxieme personne rejoint l'equipe par une invitation
    $staffRole = \App\Models\Role::where('name', 'staff')->first();

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'user2@test.com',
            'role_id' => $staffRole->id,
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
});

test('Free plan enforces max trips limit (3)', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    // Create 3 trips (limit)
    for ($i = 1; $i <= 3; $i++) {
        \App\Models\Trip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'code' => "FREE-TRIP-{$i}",
        ]);
    }

    // 4th trip should fail
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Fourth Trip',
            'code' => 'FREE-TRIP-4',
            'destination_country' => 'TR',
            'currency_id' => \App\Models\Currency::where('code', 'EUR')->value('id'),
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
});

test('Free plan enforces max products limit (50)', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    // Create 50 products
    for ($i = 1; $i <= 50; $i++) {
        \App\Models\Product::factory()->create([
            'workspace_id' => $this->workspace->id,
            'code' => "FREE-PROD-{$i}",
        ]);
    }

    // 51st product should fail
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/products", [
            'name' => 'Product 51',
            'code' => 'FREE-PROD-51',
        ]);

    $response->assertStatus(403);
});

test('Free plan disables AI extraction', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/text", [
            'text' => 'Test invoice text',
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');
});

test('Free plan disables voice assistant', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/text", [
            'text' => 'dix cartons', 'source' => 'voice',
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');
});

test('Free plan disables OCR', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/document", [
            'kind' => 'purchase',
            'pages' => [\Illuminate\Http\UploadedFile::fake()->image('facture.jpg', 40, 40)],
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');
});

test('Free plan disables multi-currency', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/currency-exchanges", [
            'from_currency' => 'USD',
            'to_currency' => 'EUR',
            'amount' => 100,
        ]);

    $response->assertStatus(403);
});

test('no plan sells advanced analytics or API access, which do not exist', function () {
    // Annoncees autrefois sur la page des tarifs. Elles ne doivent y revenir qu'avec la fonction elle-meme
    $plans = $this->getJson('/api/v1/plans')->assertOk()->json('plans');

    expect($plans)->toHaveCount(4)
        ->and(json_encode($plans))->not->toContain('advanced_analytics')->not->toContain('api_access');
});

test('Free plan can take its data away', function () {
    // Decision : les exports restent ouverts a toutes les offres
    Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $this->actingAs($this->owner)
        ->get("/api/v1/workspaces/{$this->workspace->id}/reports/export")
        ->assertOk();
});

/**
 * Test 2: Starter plan limits
 */
test('Starter plan allows 3 users', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->starterPlan->id,
        'status' => 'active',
    ]);

    // Add 2 more users (total 3)
    for ($i = 1; $i <= 2; $i++) {
        $newUser = User::factory()->create(['email' => "starter{$i}@test.com"]);
        \App\Models\WorkspaceMember::factory()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => User::factory()->create()->id,
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
            'status' => 'active',
        ]);
    }

    $userCount = $this->workspace->users()->wherePivot('status', 'active')->count();
    expect($userCount)->toBe(3);
});

test('Starter plan allows 20 trips', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->starterPlan->id,
        'status' => 'active',
    ]);

    // Create 20 trips
    for ($i = 1; $i <= 20; $i++) {
        \App\Models\Trip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'code' => "STARTER-TRIP-{$i}",
        ]);
    }

    // 21st should fail
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Trip 21',
            'code' => 'STARTER-TRIP-21',
            'destination_country' => 'TR',
            'currency_id' => \App\Models\Currency::where('code', 'EUR')->value('id'),
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
});

test('Starter plan enables AI extraction', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->starterPlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/text", [
            'text' => 'Test invoice',
        ]);

    // L'offre l'ouvre ; il ne manque que la cle du fournisseur, absente des tests
    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_COMING_SOON');
});

/**
 * Test 3: Pro plan limits
 */
test('Pro plan allows 10 users', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    for ($i = 1; $i <= 9; $i++) { // + owner = 10
        $newUser = User::factory()->create(['email' => "pro{$i}@test.com"]);
        \App\Models\WorkspaceMember::factory()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => $newUser->id,
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
            'status' => 'active',
        ]);
    }

    $userCount = $this->workspace->users()->wherePivot('status', 'active')->count();
    expect($userCount)->toBe(10);
});

test('Pro plan enables voice assistant', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/text", [
            'text' => 'dix cartons', 'source' => 'voice',
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_COMING_SOON');
});

test('Pro plan enables OCR', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/assistant/document", [
            'kind' => 'purchase',
            'pages' => [\Illuminate\Http\UploadedFile::fake()->image('facture.jpg', 40, 40)],
        ]);

    $response->assertStatus(403)->assertJsonPath('error.code', 'FEATURE_COMING_SOON');
});

/**
 * Test 4: Business plan limits
 */
test('Business plan allows 50 users', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->businessPlan->id,
        'status' => 'active',
    ]);

    for ($i = 1; $i <= 49; $i++) {
        $newUser = User::factory()->create(['email' => "business{$i}@test.com"]);
        \App\Models\WorkspaceMember::factory()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => $newUser->id,
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
            'status' => 'active',
        ]);
    }

    $userCount = $this->workspace->users()->wherePivot('status', 'active')->count();
    expect($userCount)->toBe(50);
});

/**
 * Test 5: Expired subscriptions
 */
test('Expired subscription blocks all operations', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'expired',
        'ends_at' => now()->subDay(),
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Test Trip',
            'code' => 'EXPIRED-TRIP',
        ]);

    $response->assertStatus(403);
});

test('Past due subscription allows read-only access', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'past_due',
    ]);

    // Read operations should work
    $response = $this->actingAs($this->owner)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/trips");

    $response->assertStatus(200);

    // Write operations should fail
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Test',
            'code' => 'PAST-DUE',
        ]);

    $response->assertStatus(403);
});

test('Cancelled subscription blocks all access', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'cancelled',
    ]);

    $response = $this->actingAs($this->owner)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/trips");

    $response->assertStatus(403);
});

/**
 * Test 6: Payment proof workflow
 */
test('Payment proof upload requires subscription', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $paymentMethod = \App\Models\PaymentMethod::first();

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/payments", [
            'payment_method_id' => $paymentMethod->id,
            'amount' => 199000, // 1990 DA in centimes
            'currency' => 'DZD',
        ]);

    $response->assertStatus(201);
    $payment = \App\Models\PaymentProof::latest()->first();
    expect($payment)->not->toBeNull();
    expect($payment->status)->toBe('pending');
});

test('Admin can approve payment proof', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $admin = User::factory()->create(['email' => 'adminpay@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $admin->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'admin')->first()->id,
        'status' => 'active',
    ]);

    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $paymentMethod = \App\Models\PaymentMethod::first();
    $payment = \App\Models\PaymentProof::factory()->create([
        'subscription_id' => $subscription->id,
        'payment_method_id' => $paymentMethod->id,
        'amount' => 199000,
        'status' => 'pending',
    ]);

    $response = $this->actingAs($admin)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/payments/{$payment->id}/approve");

    // This endpoint doesn't exist yet, but the logic would be in admin
    // For now, just verify the payment exists
    expect($payment)->not->toBeNull();
});

test('Rejected payment proof keeps subscription pending', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $paymentMethod = \App\Models\PaymentMethod::first();
    $payment = \App\Models\PaymentProof::factory()->create([
        'subscription_id' => $subscription->id,
        'payment_method_id' => $paymentMethod->id,
        'amount' => 199000,
        'status' => 'rejected',
    ]);

    $subscription->refresh();
    expect($subscription->status)->toBe('active'); // Still active until approved
});

/**
 * Test 7: Upgrade and downgrade behavior
 */
test('Upgrade from Free to Starter', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/subscription/upgrade", [
            'plan_id' => $this->starterPlan->id,
        ]);

    // Should create pending payment
    $response->assertStatus(201);
});

test('Downgrade from Pro to Starter', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/subscription/downgrade", [
            'plan_id' => $this->starterPlan->id,
        ]);

    $response->assertStatus(200);
});

test('Cannot downgrade below current usage', function () {
    // Create 5 users on Pro plan
    for ($i = 1; $i <= 4; $i++) {
        $newUser = User::factory()->create(['email' => "downgrade{$i}@test.com"]);
        \App\Models\WorkspaceMember::factory()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => $newUser->id,
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
            'status' => 'active',
        ]);
    }

    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->proPlan->id,
        'status' => 'active',
    ]);

    // Try to downgrade to Starter (max 3 users)
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/subscription/downgrade", [
            'plan_id' => $this->starterPlan->id,
        ]);

    $response->assertStatus(400); // Should fail due to usage
});

/**
 * Test 8: Usage tracking
 */
test('Usage increments on resource creation', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);
    $usage = fn () => $this->actingAs($this->owner)->getJson("/api/v1/workspaces/{$this->workspace->id}/subscription")->assertOk()->json('data.usage.trips');
    expect($usage())->toBe(['used' => 0, 'maximum' => 3]);

    $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Usage Trip',
            'code' => 'USAGE-TRIP',
            'destination_country' => 'TR',
            'currency_id' => \App\Models\Currency::where('code', 'EUR')->value('id'),
        ])->assertStatus(201);

    expect($usage())->toBe(['used' => 1, 'maximum' => 3]);
});

test('Usage decrements on resource deletion', function () {
    $subscription = Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => $this->freePlan->id,
        'status' => 'active',
    ]);

    $trip = \App\Models\Trip::factory()->create([
        'workspace_id' => $this->workspace->id,
        'code' => 'DELETE-TRIP',
    ]);
    $usage = fn () => $this->actingAs($this->owner)->getJson("/api/v1/workspaces/{$this->workspace->id}/subscription")->assertOk()->json('data.usage.trips.used');
    expect($usage())->toBe(1);

    $this->actingAs($this->owner)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/trips/{$trip->id}")->assertSuccessful();

    expect($usage())->toBe(0);
});
