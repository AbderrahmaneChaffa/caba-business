<?php

use App\Models\LandedCost;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->trip = $this->company->post('trips', ['name' => 'Istanbul', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->assertCreated()->json('data.id');
    $this->cost = fn (string $path, string $as = 'owner') => $this->company->get("{$path}/landed-cost", $as)->assertOk()->json('data');
});

test('scenario de reference : 585 EUR, 146 250 DZD, 1,4625 EUR et 365,625 DZD la piece', function () {
    $purchase = purchase($this->company, ['trip_id' => $this->trip])->json('data.id');
    foreach (['200' => 'travel-accommodation', '150' => 'transport-shipping', '135' => 'travel-accommodation'] as $amount => $category) {
        expense($this->company, ['trip_id' => $this->trip, 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'amount' => (string) $amount, 'expense_category_id' => category($category)])->assertCreated();
    }

    $cost = ($this->cost)("purchases/{$purchase}");
    expect($cost)->status->toBe('actual')->product_cost_dzd->toBe('25000.000000')->expenses_dzd->toBe('121250.000000')->total_dzd->toBe('146250.000000')
        ->and($cost['items'][0])->unit_cost_dzd->toBe('365.625000')->unit_cost->toBe('1.462500')->currency->toBe('EUR')->version->toBe(4)
        ->and(collect($cost['items'][0]['by_category'])->pluck('amount_dzd', 'category.slug')->sortKeys()->all())
        ->toBe(['transport-shipping' => '37500.000000', 'travel-accommodation' => '83750.000000']);

    $trip = ($this->cost)("trips/{$this->trip}");
    expect($trip)->trip_total_dzd->toBe('146250.000000')->not_carried_dzd->toBe('0.000000')->trip_in_progress->toBeTrue();
});

test('le cout du voyage est la somme exacte des achats et des depenses, meme quand rien ne tombe juste', function () {
    foreach ([['1', '7.77'], ['3', '0.01'], ['7', '123.456789']] as $i => [$quantity, $price]) {
        purchase($this->company, ['trip_id' => $this->trip, 'exchange_rate' => '247.13371337', 'shipping_cost' => '1', 'items' => [
            line($this->company, "A{$i}", $quantity, $price), line($this->company, "B{$i}", '11', $price),
        ]])->assertCreated();
    }
    foreach (['proportional_value', 'proportional_quantity', 'none'] as $method) {
        expense($this->company, ['trip_id' => $this->trip, 'amount' => '1000.000001', 'allocation_type' => $method])->assertCreated();
    }
    $trip = ($this->cost)("trips/{$this->trip}");
    $summary = $this->company->get("trips/{$this->trip}/summary")->json('data');

    expect($trip['trip_total_dzd'])->toBe($summary['spent_dzd'])
        ->and($trip['not_carried_dzd'])->toBe('1000.000001')
        ->and($trip['expenses_dzd'])->toBe('2000.000002')
        ->and($trip['items'])->toHaveCount(6)
        ->and(sumOf($trip['items'], 'total_dzd'))->toBe($trip['total_dzd']);
});

test('chaque changement ajoute une version et n en modifie aucune', function () {
    $data = purchase($this->company, ['trip_id' => $this->trip])->json('data');
    $item = $data['items'][0]['id'];
    $history = fn () => $this->company->get("purchases/{$data['id']}/items/{$item}/landed-costs")->assertOk()->json('data');
    expect($history())->toHaveCount(1)->and($history()[0])->unit_cost_dzd->toBe('62.500000')->is_current->toBeTrue();

    $expense = expense($this->company, ['trip_id' => $this->trip, 'amount' => '40000'])->json('data.id');
    $first = DB::table('landed_costs')->where('version', 1)->first(['total_landed_cost', 'calculated_at']);
    // Rien ne change pour le cout : pas de version
    $this->company->put("expenses/{$expense}", ['notes' => 'Vu', 'vendor' => 'Hotel'])->assertOk();
    $this->company->put("purchases/{$data['id']}", ['notes' => 'Vu'])->assertOk();
    $this->company->put("expenses/{$expense}/cancel", ['reason' => 'Doublon'])->assertOk();

    expect(array_column($history(), 'unit_cost_dzd'))->toBe(['62.500000', '162.500000', '62.500000'])
        ->and(array_column($history(), 'version'))->toBe([3, 2, 1])
        ->and(array_column($history(), 'is_current'))->toBe([true, false, false])
        ->and($history()[1]['expenses'])->toBe(['EXP-0001'])
        ->and($history()[0]['calculated_by'])->toBe($this->company->members['owner']->name)
        ->and(DB::table('landed_costs')->where('version', 1)->first(['total_landed_cost', 'calculated_at']))->toEqual($first);
});

test('le cout dit s il est reel, estime ou incomplet', function () {
    $purchase = purchase($this->company, ['trip_id' => $this->trip])->json('data.id');
    $status = fn () => ($this->cost)("purchases/{$purchase}")['status'];
    expect($status())->toBe('actual');

    $estimate = expense($this->company, ['trip_id' => $this->trip, 'is_estimated' => true])->json('data.id');
    expect($status())->toBe('estimated');
    $pending = expense($this->company, ['trip_id' => $this->trip, 'amount' => '500'], 'staff')->json('data.id');
    expect(($this->cost)("purchases/{$purchase}"))->status->toBe('incomplete')->pending_dzd->toBe('500.000000');

    $this->company->put("expenses/{$pending}/approve", [])->assertOk();
    // La facture arrive : le montant reel remplace l'estimation
    $this->company->put("expenses/{$estimate}", ['amount' => '80000', 'is_estimated' => false])->assertOk();
    expect(($this->cost)("purchases/{$purchase}"))->status->toBe('actual')->expenses_dzd->toBe('80500.000000');
});

test('un achat annule n a plus de cout en vigueur, son historique reste', function () {
    $data = purchase($this->company, ['trip_id' => $this->trip])->json('data');
    $other = purchase($this->company, ['trip_id' => $this->trip])->json('data.id');
    expense($this->company, ['trip_id' => $this->trip, 'amount' => '1000'])->assertCreated();
    expect(($this->cost)("purchases/{$other}")['expenses_dzd'])->toBe('500.000000');

    $this->company->put("purchases/{$data['id']}/status", ['status' => 'cancelled', 'reason' => 'Rupture'])->assertOk();
    expect(($this->cost)("purchases/{$data['id']}")['items'])->toBe([])
        ->and(($this->cost)("purchases/{$other}")['expenses_dzd'])->toBe('1000.000000')
        ->and(DB::table('purchase_items')->where('purchase_id', $data['id'])->value('landed_cost_per_unit_dzd'))->toBeNull();
    $this->company->get("purchases/{$data['id']}/items/{$data['items'][0]['id']}/landed-costs")->assertJsonCount(2, 'data')->assertJsonPath('data.0.is_current', false);

    // Repris : une nouvelle version, dans la suite
    $this->company->put("purchases/{$data['id']}/status", ['status' => 'draft'])->assertOk();
    $this->company->put("purchases/{$data['id']}/status", ['status' => 'ordered'])->assertOk();
    expect(($this->cost)("purchases/{$data['id']}")['items'][0]['version'])->toBe(3);
});

test('changer le contenu du carton ou le taux ne reecrit pas un cout passe', function () {
    $product = boxedProduct($this->company);
    $purchase = purchase($this->company, ['trip_id' => $this->trip, 'items' => [['product_id' => $product]]])->json('data.id');
    $this->company->put("products/{$product}", ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '50']]])->assertOk();
    $this->company->post('exchange-rates', ['currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '300', 'rate_date' => '2026-12-20'])->assertCreated();
    expect(($this->cost)("purchases/{$purchase}")['items'][0])->unit_cost_dzd->toBe('62.500000')->version->toBe(1);
});

test('les couts de revient sont reserves aux roles prevus', function () {
    $data = purchase($this->company, ['trip_id' => $this->trip])->json('data');
    $paths = ["purchases/{$data['id']}/landed-cost", "trips/{$this->trip}/landed-cost", "purchases/{$data['id']}/items/{$data['items'][0]['id']}/landed-costs"];

    foreach ($paths as $path) {
        foreach (['owner', 'admin', 'manager', 'accountant'] as $role) {
            $this->company->get($path, $role)->assertOk();
        }
        $this->company->get($path, 'staff')->assertForbidden();
        Company::create()->get($path)->assertNotFound();
    }
    // Ni par un detour : la fiche de l'achat ne le montre pas a un employe
    $this->company->get("purchases/{$data['id']}", 'staff')->assertJsonMissingPath('data.items.0.landed_cost_per_unit_dzd');
    $this->company->get("purchases/{$data['id']}", 'accountant')->assertJsonPath('data.items.0.landed_cost_per_unit_dzd', '62.500000');
});

test('la base garantit une seule version en vigueur et un total egal a la somme', function () {
    purchase($this->company)->assertCreated();
    $row = (array) DB::table('landed_costs')->first();

    expect(fn () => DB::transaction(fn () => DB::table('landed_costs')->insert([...$row, 'id' => fake()->uuid(), 'version' => 2])))->toThrow(QueryException::class)
        ->and(fn () => DB::transaction(fn () => DB::table('landed_costs')->update(['total_landed_cost' => '1'])))->toThrow(QueryException::class);
});

test('costs:refresh reconstruit les couts manquants et ne touche pas a ceux qui sont justes', function () {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();
    purchase($this->company)->assertCreated();
    expense($this->company, ['trip_id' => $this->trip])->assertCreated();
    $costs = fn () => LandedCost::withoutGlobalScopes()->current()->orderBy('purchase_item_id')->pluck('landed_cost_per_unit_dzd')->all();
    $expected = $costs();

    Artisan::call('costs:refresh');
    expect(Artisan::output())->toContain('0 version(s)');
    DB::table('landed_costs')->delete();
    Artisan::call('costs:refresh');
    expect(Artisan::output())->toContain('2 version(s)')->and($costs())->toBe($expected);
});
