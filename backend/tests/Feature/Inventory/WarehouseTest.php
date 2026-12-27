<?php

use App\Models\InventoryBatch;
use App\Models\StockMovement;
use App\Models\Warehouse;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
});

test('le premier depot est celui par defaut, et il y en a toujours un seul', function () {
    $main = warehouse($this->company, 'Alger');
    $other = warehouse($this->company, 'Oran', ['city' => 'Oran', 'manager_name' => 'Karim', 'manager_phone' => '0550 00 00 00']);
    $defaults = fn () => collect($this->company->get('warehouses')->json('data'))->where('is_default', true)->pluck('id')->all();
    $put = fn (string $id, array $data) => $this->company->put("warehouses/{$id}", $data);
    expect($defaults())->toBe([$main]);

    $put($main, ['is_default' => false])->assertStatus(409)->assertJsonPath('error.code', 'DEFAULT_WAREHOUSE');
    $put($main, ['is_active' => false])->assertStatus(409)->assertJsonPath('error.code', 'DEFAULT_WAREHOUSE');
    $this->company->delete("warehouses/{$main}")->assertStatus(409)->assertJsonPath('error.code', 'DEFAULT_WAREHOUSE');

    $put($other, ['is_default' => true])->assertOk();
    expect($defaults())->toBe([$other]);

    $this->company->post('warehouses', ['name' => 'Oran'])->assertStatus(422)->assertJsonValidationErrors('name');
    $this->company->delete("warehouses/{$main}")->assertNoContent();
    expect(fn () => DB::transaction(fn () => DB::table('warehouses')->insert(['id' => fake()->uuid(), 'workspace_id' => $this->company->workspace->id, 'code' => 'X', 'name' => 'X', 'is_default' => true])))
        ->toThrow(QueryException::class, 'warehouses_one_default');
});

test('un depot qui contient de la marchandise ne se ferme pas, et un depot utilise ne s\'efface pas', function () {
    warehouse($this->company, 'Alger');
    $shop = warehouse($this->company, 'Boutique');
    receive($this->company, ordered($this->company, $this->product, '10', '100'), ['warehouse_id' => $shop])->assertCreated();
    expect(collect($this->company->get('warehouses')->json('data'))->firstWhere('id', $shop)['products_count'])->toBe(1);

    $this->company->put("warehouses/{$shop}", ['is_active' => false])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_NOT_EMPTY');
    adjust($this->company, $this->product, ['quantity' => '10', 'warehouse_id' => $shop])->assertCreated();
    $this->company->put("warehouses/{$shop}", ['is_active' => false])->assertOk();
    $this->company->delete("warehouses/{$shop}")->assertStatus(409);

    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'found', 'quantity' => '1', 'warehouse_id' => $shop])->assertStatus(422)->assertJsonValidationErrors('warehouse_id');
});

test('le depot cree tout seul porte un nom dans la langue de l\'espace', function (string $locale, string $name) {
    $this->company->workspace->update(['default_locale' => $locale]);
    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'opening', 'quantity' => '1', 'unit_cost' => '10'])->assertCreated()->assertJsonPath('data.warehouse.name', $name);
})->with([['fr', 'Dépôt principal'], ['ar', 'المخزن الرئيسي'], ['en', 'Main warehouse']]);

test('chaque role ne fait que ce que ses permissions de stock autorisent', function (string $role, bool $moves, bool $managesWarehouses, bool $receives, bool $undoes) {
    stocked($this->company, $this->product, '10', '100');
    $shop = warehouse($this->company, 'Boutique');
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    $sent = transfer($this->company, $this->product, $main, $shop, '1', ['in_transit' => true])->json('data.id');
    $order = ordered($this->company, $this->product, '5', '100');
    $may = fn (bool $allowed, int $success = 200) => $allowed ? $success : 403;

    foreach (['inventory/stock', "inventory/stock/{$this->product}", 'inventory/batches', 'inventory/movements', 'inventory/adjustments', 'inventory/transfers', "inventory/transfers/{$sent}", 'warehouses'] as $path) {
        $this->company->get($path, $role)->assertOk();
    }
    $this->company->get('inventory/low-stock', $role)->assertStatus($may($role !== 'accountant'));
    adjust($this->company, $this->product, ['quantity' => '1'], $role)->assertStatus($may($moves, 201));
    transfer($this->company, $this->product, $main, $shop, '1', as: $role)->assertStatus($may($moves, 201));
    $this->company->put("inventory/transfers/{$sent}/receive", ['received_date' => '2026-12-23'], $role)->assertStatus($may($moves));
    $this->company->put("inventory/transfers/{$sent}/cancel", [], $role)->assertStatus($moves ? 409 : 403);
    $this->company->post('warehouses', ['name' => 'Nouveau'], $role)->assertStatus($may($managesWarehouses, 201));
    $this->company->put("warehouses/{$shop}", ['city' => 'Oran'], $role)->assertStatus($may($managesWarehouses));
    $this->company->delete("warehouses/{$shop}", $role)->assertStatus($managesWarehouses ? 409 : 403);

    receive($this->company, $order, [], $role)->assertStatus($may($receives, 201));
    $reception = $receives ? $this->company->get("purchases/{$order}/receptions")->json('data.0.id') : receive($this->company, $order)->json('data.0.id');
    $this->company->post("purchases/{$order}/receptions/{$reception}/cancel", ['reason' => 'Essai'], $role)->assertStatus($may($undoes));
})->with([
    'owner' => ['owner', true, true, true, true],
    'admin' => ['admin', true, true, true, true],
    'manager' => ['manager', true, true, true, true],
    'staff' => ['staff', false, false, true, true],
    'accountant' => ['accountant', false, false, false, false],
]);

test('une autre entreprise ne voit ni n\'utilise rien du stock', function () {
    $purchase = stocked($this->company, $this->product, '10', '100');
    $shop = warehouse($this->company, 'Boutique');
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    $sent = transfer($this->company, $this->product, $main, $shop, '1', ['in_transit' => true])->json('data.id');
    $adjustment = adjust($this->company, $this->product, ['quantity' => '1'])->json('data.id');
    $reception = $this->company->get("purchases/{$purchase}/receptions")->json('data.0.id');

    $other = Company::create();
    $own = boxedProduct($other);
    $ownPurchase = ordered($other, $own, '5', '100');

    foreach (['inventory/stock', 'inventory/batches', 'inventory/movements', 'inventory/adjustments', 'inventory/transfers', 'inventory/low-stock', 'warehouses'] as $path) {
        expect(json_encode($other->get($path)->assertOk()->json('data')))->not->toContain($main)->not->toContain($this->product);
    }
    $other->get('inventory/valuation')->assertJsonPath('data.products', 0);
    $other->get("inventory/stock/{$this->product}")->assertNotFound();
    $other->get("inventory/adjustments/{$adjustment}")->assertNotFound();
    $other->get("inventory/transfers/{$sent}")->assertNotFound();
    $other->put("inventory/transfers/{$sent}/receive", ['received_date' => '2026-12-23'])->assertNotFound();
    $other->put("inventory/transfers/{$sent}/cancel", [])->assertNotFound();
    $other->put("warehouses/{$shop}", ['name' => 'Pirate'])->assertNotFound();
    $other->delete("warehouses/{$shop}")->assertNotFound();
    $other->get("purchases/{$purchase}/receptions")->assertNotFound();
    receive($other, $purchase)->assertNotFound();
    $other->post("purchases/{$ownPurchase}/receptions/{$reception}/cancel", ['reason' => 'X'])->assertNotFound();

    receive($other, $ownPurchase, ['warehouse_id' => $shop])->assertStatus(422)->assertJsonValidationErrors('warehouse_id');
    receive($other, $ownPurchase, ['items' => [['purchase_item_id' => $this->company->get("purchases/{$purchase}")->json('data.items.0.id'), 'quantity' => '1']]])
        ->assertStatus(422)->assertJsonValidationErrors('items.0.purchase_item_id');
    adjust($other, $this->product, ['quantity' => '1'])->assertStatus(422)->assertJsonValidationErrors('product_id');
    adjust($other, $own, ['quantity' => '1', 'warehouse_id' => $main])->assertStatus(422)->assertJsonValidationErrors('warehouse_id');
    transfer($other, $own, $main, $shop, '1')->assertStatus(422)->assertJsonValidationErrors(['from_warehouse_id', 'to_warehouse_id']);
    foreach (["product_id={$this->product}", "warehouse_id={$main}"] as $filter) {
        $other->get("inventory/batches?{$filter}")->assertStatus(422);
        $other->get("inventory/movements?{$filter}")->assertStatus(422);
    }

    // PostgreSQL le refuse aussi
    receive($other, $ownPurchase)->assertCreated();
    foreach (['warehouse_id' => $main, 'product_id' => $this->product] as $column => $id) {
        expect(fn () => DB::transaction(fn () => DB::table('inventory_batches')->where('workspace_id', $other->workspace->id)->update([$column => $id])))
            ->toThrow(QueryException::class, "inventory_batches_{$column}_same_workspace");
    }
});

test('sans espace de travail etabli, le stock ne se lit pas', function (string $model) {
    app()->forgetInstance('current_workspace_id');
    config(['workspace.id' => null]);

    expect(fn () => $model::query()->count())->toThrow(LogicException::class);
})->with([Warehouse::class, InventoryBatch::class, StockMovement::class]);
