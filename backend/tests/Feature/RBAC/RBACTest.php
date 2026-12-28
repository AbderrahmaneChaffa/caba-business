<?php

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use App\Models\Permission;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission as SpatiePermission;

uses()->group('rbac');

beforeEach(function () {
    // Get system roles
    $this->ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();
    $this->adminRole = Role::where('name', 'admin')->whereNull('workspace_id')->first();
    $this->managerRole = Role::where('name', 'manager')->whereNull('workspace_id')->first();
    $this->staffRole = Role::where('name', 'staff')->whereNull('workspace_id')->first();
    $this->accountantRole = Role::where('name', 'accountant')->whereNull('workspace_id')->first();

    // Create workspace
    $this->owner = User::factory()->create([
        'email' => 'owner@test.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $this->workspace = Workspace::factory()->create([
        'name' => 'Test Workspace',
        'slug' => 'test-workspace-' . Str::random(6),
        'owner_id' => $this->owner->id,
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->owner->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->ownerRole->id,
        'status' => 'active',
    ]);

    // Tout espace reel a un abonnement ; sans lui, l'offre gratuite n'admet que le proprietaire
    \App\Models\Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => \App\Models\Plan::where('slug', 'pro')->sole()->id,
    ]);

    // Create members with different roles
    $this->admin = User::factory()->create(['email' => 'admin@test.com']);
    WorkspaceMember::factory()->create([
        'user_id' => $this->admin->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->adminRole->id,
        'status' => 'active',
    ]);

    $this->manager = User::factory()->create(['email' => 'manager@test.com']);
    WorkspaceMember::factory()->create([
        'user_id' => $this->manager->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->managerRole->id,
        'status' => 'active',
    ]);

    $this->staff = User::factory()->create(['email' => 'staff@test.com']);
    WorkspaceMember::factory()->create([
        'user_id' => $this->staff->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->staffRole->id,
        'status' => 'active',
    ]);

    $this->accountant = User::factory()->create(['email' => 'accountant@test.com']);
    WorkspaceMember::factory()->create([
        'user_id' => $this->accountant->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->accountantRole->id,
        'status' => 'active',
    ]);
});

/**
 * Test 1: Owner permissions - full access
 */
test('Owner can manage workspace settings', function () {
    $response = $this->actingAs($this->owner)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}", [
            'name' => 'Updated Workspace',
        ]);

    $response->assertStatus(200);
});

test('Owner can manage users', function () {
    $newUser = User::factory()->create(['email' => 'new@test.com']);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => Role::where('name', 'staff')->first()->id,
        ]);

    $response->assertStatus(201);
});

test('Owner can manage roles', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/roles", [
            'name' => 'custom_role',
            'description' => 'Custom role',
            'permissions' => [],
        ]);

    $response->assertStatus(201);
});

test('Owner can delete workspace', function () {
    $response = $this->actingAs($this->owner)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}");

    $response->assertStatus(200);
});

test('Owner can manage subscription', function () {
    $response = $this->actingAs($this->owner)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/subscription");

    $response->assertStatus(200);
});

/**
 * Test 2: Admin permissions - full access except workspace deletion
 */
test('Admin can manage workspace settings', function () {
    $response = $this->actingAs($this->admin)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}", [
            'name' => 'Updated by Admin',
        ]);

    $response->assertStatus(200);
});

test('Admin can manage users', function () {
    $newUser = User::factory()->create(['email' => 'new2@test.com']);

    $response = $this->actingAs($this->admin)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(201);
});

test('Admin can manage roles', function () {
    $response = $this->actingAs($this->admin)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/roles", [
            'name' => 'admin_custom_role',
            'description' => 'Custom role by admin',
        ]);

    $response->assertStatus(201);
});

test('Admin cannot delete workspace', function () {
    $response = $this->actingAs($this->admin)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}");

    $response->assertStatus(403);
});

test('Admin cannot manage subscription', function () {
    $response = $this->actingAs($this->admin)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/subscription/upgrade", [
            'plan_id' => 'some-plan-id',
        ]);

    $response->assertStatus(403);
});

/**
 * Test 3: Manager permissions - operational access
 */
test('Manager can create trips', function () {
    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'New Trip',
            'code' => 'TRIP-001',
            'destination_country' => 'TR',
            'currency_id' => \App\Models\Currency::where('code', 'EUR')->value('id'),
        ]);

    $response->assertStatus(201);
});

test('Manager can manage trips', function () {
    $trip = \App\Models\Trip::factory()->create([
        'workspace_id' => $this->workspace->id,
        'code' => 'TRIP-TEST',
    ]);

    $response = $this->actingAs($this->manager)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/trips/{$trip->id}", [
            'name' => 'Updated Trip',
        ]);

    $response->assertStatus(200);
});

test('Manager can manage suppliers', function () {
    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/suppliers", [
            'name' => 'New Supplier',
            'code' => 'SUP-001',
        ]);

    $response->assertStatus(201);
});

test('Manager can manage products', function () {
    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/products", [
            'name' => 'New Product',
            'code' => 'PROD-001',
        ]);

    $response->assertStatus(201);
});

test('Manager can manage inventory', function () {
    $warehouse = \App\Models\Warehouse::factory()->create([
        'workspace_id' => $this->workspace->id,
    ]);
    $product = \App\Models\Product::factory()->create(['workspace_id' => $this->workspace->id]);

    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/inventory/adjustments", [
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => '5',
            'unit_cost' => '100',
            'type' => 'increase',
            'reason' => 'count_correction',
        ]);

    $response->assertStatus(201);
});

test('Manager can manage sales', function () {
    $customer = \App\Models\Customer::factory()->create([
        'workspace_id' => $this->workspace->id,
    ]);

    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/sales", [
            'customer_id' => $customer->id,
            'code' => 'SAL-001',
        ]);

    $response->assertStatus(201);
});

test('Manager cannot manage users', function () {
    $newUser = User::factory()->create(['email' => 'new3@test.com']);

    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403);
});

test('Manager cannot manage roles', function () {
    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/roles", [
            'name' => 'manager_role',
        ]);

    $response->assertStatus(403);
});

test('Manager cannot manage subscription', function () {
    // Son role le lui montre (« view_subscription ») ; payer et changer d'offre restent au proprietaire
    $this->actingAs($this->manager)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/subscription")->assertStatus(200);

    foreach (['subscription/upgrade', 'subscription/downgrade', 'subscription/reactivate', 'payments'] as $path) {
        $this->actingAs($this->manager)
            ->postJson("/api/v1/workspaces/{$this->workspace->id}/{$path}", ['plan_id' => \App\Models\Plan::where('slug', 'free')->value('id'), 'billing_cycle' => 'monthly'])
            ->assertStatus(403);
    }
});

/**
 * Test 4: Staff permissions - limited operational access
 */
test('Staff can view trips', function () {
    $trip = \App\Models\Trip::factory()->create([
        'workspace_id' => $this->workspace->id,
        'code' => 'TRIP-STAFF',
    ]);

    $response = $this->actingAs($this->staff)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/trips");

    $response->assertStatus(200);
    expect($response['data'])->toHaveCount(1);
});

test('Staff can create purchases', function () {
    $supplier = \App\Models\Supplier::factory()->create([
        'workspace_id' => $this->workspace->id,
    ]);
    $product = \App\Models\Product::factory()->create(['workspace_id' => $this->workspace->id]);

    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/purchases", [
            'supplier_id' => $supplier->id,
            'code' => 'PUR-STAFF',
            'order_date' => '2026-12-20',
            'currency_id' => \App\Models\Currency::where('is_base', true)->value('id'),
            'items' => [['product_id' => $product->id, 'unit_id' => $product->base_unit_id, 'quantity' => '1', 'unit_price' => '100']],
        ]);

    $response->assertStatus(201);
});

test('Staff can create expenses', function () {
    $category = \App\Models\ExpenseCategory::first();

    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/expenses", [
            'expense_category_id' => $category->id,
            'code' => 'EXP-STAFF',
            'expense_date' => '2026-12-20',
            'amount' => 1000,
            'currency_id' => \App\Models\Currency::where('is_base', true)->value('id'),
        ]);

    $response->assertStatus(201);
});

test('Staff can create sales', function () {
    $customer = \App\Models\Customer::factory()->create([
        'workspace_id' => $this->workspace->id,
    ]);

    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/sales", [
            'customer_id' => $customer->id,
            'code' => 'SAL-STAFF',
        ]);

    $response->assertStatus(201);
});

test('Staff cannot manage users', function () {
    $newUser = User::factory()->create(['email' => 'new4@test.com']);

    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403);
});

test('Staff cannot manage roles', function () {
    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/roles", [
            'name' => 'staff_role',
        ]);

    $response->assertStatus(403);
});

test('Staff cannot approve expenses', function () {
    $expense = \App\Models\Expense::factory()->create([
        'workspace_id' => $this->workspace->id,
        'status' => 'submitted',
    ]);

    $response = $this->actingAs($this->staff)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/expenses/{$expense->id}/approve");

    $response->assertStatus(403);
});

test('Staff cannot manage subscription', function () {
    $response = $this->actingAs($this->staff)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/subscription");

    $response->assertStatus(403);
});

/**
 * Test 5: Accountant permissions - financial access
 */
test('Accountant can view financial reports', function () {
    $response = $this->actingAs($this->accountant)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/reports");

    $response->assertStatus(200);
    $response = $this->actingAs($this->accountant)
        ->getJson("/api/v1/workspaces/{$this->workspace->id}/reports/result");

    $response->assertStatus(200);
});

test('Accountant can approve expenses', function () {
    $expense = \App\Models\Expense::factory()->create([
        'workspace_id' => $this->workspace->id,
        'status' => 'submitted',
    ]);

    $response = $this->actingAs($this->accountant)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/expenses/{$expense->id}/approve");

    $response->assertStatus(200);
});

test('Accountant can manage payments', function () {
    $dinar = \App\Models\Currency::where('is_base', true)->value('id');
    $purchase = \App\Models\Purchase::factory()->create([
        'workspace_id' => $this->workspace->id,
        'code' => 'PUR-PAY',
        'currency_id' => $dinar,
        'subtotal' => 10000, 'total_amount' => 10000, 'balance_due' => 10000,
    ]);

    $paymentMethod = \App\Models\PaymentMethod::first();

    $response = $this->actingAs($this->accountant)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/purchases/{$purchase->id}/payments", [
            'payment_method_id' => $paymentMethod->id,
            'amount' => 10000,
            'currency_id' => $dinar,
            'payment_date' => '2026-12-20',
        ]);

    $response->assertStatus(201);
});

test('Accountant can manage invoices', function () {
    app()->instance('current_workspace_id', $this->workspace->id);
    $sale = \App\Models\Sale::factory()->create([
        'workspace_id' => $this->workspace->id,
        'code' => 'SAL-INV',
        'status' => 'confirmed',
    ]);

    $response = $this->actingAs($this->accountant)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invoices", [
            'sale_id' => $sale->id,
        ]);

    $response->assertStatus(201);
});

test('Accountant cannot manage users', function () {
    $newUser = User::factory()->create(['email' => 'new5@test.com']);

    $response = $this->actingAs($this->accountant)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403);
});

test('Accountant cannot manage roles', function () {
    $response = $this->actingAs($this->accountant)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/roles", [
            'name' => 'accountant_role',
        ]);

    $response->assertStatus(403);
});

test('Accountant cannot create trips', function () {
    $response = $this->actingAs($this->accountant)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/trips", [
            'name' => 'Accountant Trip',
            'code' => 'TRIP-ACC',
        ]);

    $response->assertStatus(403);
});

/**
 * Test 6: Permission enforcement in middleware
 */
test('CheckPermission middleware enforces permissions', function () {
    // Staff trying to access admin-only endpoint
    $response = $this->actingAs($this->staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/members", [
            'user_id' => User::factory()->create()->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403)
        ->assertJsonPath('error.code', 'ACCESS_DENIED');
});

test('CheckRole middleware enforces roles', function () {
    // Staff trying to access owner-only endpoint
    $response = $this->actingAs($this->staff)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}");

    $response->assertStatus(403);
});

test('Member cannot grant themselves additional permissions', function () {
    // Staff tries to update their own role to admin
    $membership = \App\Models\WorkspaceMember::where('user_id', $this->staff->id)
        ->where('workspace_id', $this->workspace->id)
        ->first();

    $response = $this->actingAs($this->staff)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/members/{$membership->id}", [
            'role_id' => $this->adminRole->id,
        ]);

    $response->assertStatus(403);
});

test('Non-owner cannot perform owner-only actions', function () {
    // Admin tries to delete workspace
    $response = $this->actingAs($this->admin)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}");

    $response->assertStatus(403);

    // Manager tries to manage subscription
    $response = $this->actingAs($this->manager)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/subscription/upgrade", [
            'plan_id' => 'pro',
        ]);

    $response->assertStatus(403);
});

test('Member cannot remove or downgrade the last owner', function () {
    // Admin tries to downgrade owner
    $ownerMembership = \App\Models\WorkspaceMember::where('user_id', $this->owner->id)
        ->where('workspace_id', $this->workspace->id)
        ->first();

    $response = $this->actingAs($this->admin)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/members/{$ownerMembership->id}", [
            'role_id' => $this->adminRole->id,
        ]);

    $response->assertStatus(403);
});

test('Role changes are audited', function () {
    $membership = \App\Models\WorkspaceMember::where('user_id', $this->staff->id)
        ->where('workspace_id', $this->workspace->id)
        ->first();

    $response = $this->actingAs($this->owner)
        ->putJson("/api/v1/workspaces/{$this->workspace->id}/members/{$membership->id}", [
            'role_id' => $this->managerRole->id,
        ]);

    $response->assertStatus(200);

    // Check audit log
    $auditLog = \App\Models\AuditLog::latest()->first();
    expect($auditLog)->not->toBeNull();
    expect($auditLog->event)->toBe('updated');
    expect($auditLog->auditable_type)->toBe(\App\Models\WorkspaceMember::class);
    expect($auditLog->auditable_id)->toBe($membership->id);
    expect($auditLog->changed_attributes)->toContain('role_id');
});