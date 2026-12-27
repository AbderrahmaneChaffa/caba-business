<?php

use App\Models\ProductPrice;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require_once __DIR__ . '/../Sales/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    // 400 montres a 62,5 DZD et 121 250 DZD de frais : 365,625 DZD piece
    $this->watch = boxedProduct($this->company, ['packagings' => [['unit_id' => unit('pack'), 'quantity' => '10'], ['unit_id' => unit('ctn'), 'quantity' => '40']]]);
    $this->order = purchase($this->company, ['items' => [['product_id' => $this->watch]]])->assertCreated()->json('data.id');
    expense($this->company, ['purchase_id' => $this->order, 'amount' => '121250'])->assertCreated();
    $this->decide = fn (array $prices, array $data = [], string $as = 'owner') => $this->company->put("products/{$this->watch}/prices", [
        'prices' => array_map(fn (string $symbol, ?string $price) => ['unit_id' => unit($symbol), 'price' => $price], array_keys($prices), $prices), ...$data,
    ], $as);
});

test('le conseil part du dernier arrivage et donne un prix par piece, paquet et carton', function () {
    $advice = $this->company->get("products/{$this->watch}/prices")->assertOk()
        ->assertJsonPath('data.basis', 'latest')->assertJsonPath('data.unit_cost_dzd', '365.625000')->assertJsonPath('data.margin', '30')
        ->assertJsonPath('data.costs.latest.purchase.id', $this->order)->assertJsonPath('data.costs.average', null)
        ->assertJsonPath('data.tiers.*.margin', ['10', '20', '30', '40', '50'])->json('data');
    $target = $advice['tiers'][2];

    expect($target['is_target'])->toBeTrue()
        ->and(array_column($target['prices'], 'price'))->toBe(['550.000000', '5250.000000', '20900.000000'])
        ->and(array_column($target['prices'], 'unit_id'))->toBe([unit('pcs'), unit('pack'), unit('ctn')])
        // 550 rapporte plus que les 30 % vises : 184,375 sur 550
        ->and($target['prices'][0])->gross_profit->toBe('184.375000')->margin_percentage->toBe('33.522727')->markup_percentage->toBe('50.427350');

    // Une autre marge s'ajoute a sa place ; un cout saisi a la main ne change rien au stock
    $this->company->get("products/{$this->watch}/prices?basis=custom&unit_cost=100&margin=25&rounding=none")->assertOk()
        ->assertJsonPath('data.tiers.*.margin', ['10', '20', '25', '30', '40', '50'])->assertJsonPath('data.tiers.2.prices.0.price', '133.340000');
    foreach (['margin=0', 'margin=96', 'rounding=psychological', 'basis=custom', 'unit_cost=-1'] as $wrong) {
        $this->company->get("products/{$this->watch}/prices?{$wrong}")->assertStatus(422);
    }
});

test('le cout du prochain arrivage et la moyenne du stock sont deux chiffres differents', function () {
    $product = boxedProduct($this->company, ['name' => 'Bracelet']);
    $this->company->get("products/{$product}/prices")->assertOk()->assertJsonPath('data.unit_cost_dzd', null)->assertJsonPath('data.tiers', []);
    stocked($this->company, $product, '10', '100', '2026-12-20', ['order_date' => '2026-12-01']);
    stocked($this->company, $product, '30', '120', '2026-12-22', ['order_date' => '2026-12-05']);
    // Une commande annulee ou en brouillon ne compte pas
    ordered($this->company, $product, '5', '900', ['order_date' => '2026-12-06', 'status' => 'draft']);

    $this->company->get("products/{$product}/prices")->assertJsonPath('data.unit_cost_dzd', '120.000000');
    $this->company->get("products/{$product}/prices?basis=average")->assertJsonPath('data.unit_cost_dzd', '115.000000')->assertJsonPath('data.costs.average.quantity', '40.000000');
});

test('un prix decide reste jusqu\'au suivant, et l\'historique garde le cout du jour', function () {
    ($this->decide)(['pcs' => '550', 'ctn' => '20900'], ['unit_cost' => '365.625', 'margin' => '30', 'rounding' => 'nearest_50'], 'manager')->assertOk()
        ->assertJsonPath('data.units.0.price', '550.000000')->assertJsonPath('data.units.0.margin_percentage', '33.522727')->assertJsonPath('data.units.1.price', null)
        ->assertJsonPath('data.units.2.price', '20900.000000');
    $first = ProductPrice::withoutGlobalScopes()->where('unit_id', unit('pcs'))->sole();

    // Seul le prix change est remplace
    ($this->decide)(['pcs' => '600', 'ctn' => '20900'])->assertOk()->assertJsonCount(3, 'data.history');
    expect($first->refresh()->ended_at)->not->toBeNull()
        ->and($first)->price->toBe('550.000000')->unit_cost_dzd->toBe('365.625000')
        ->and(ProductPrice::withoutGlobalScopes()->whereNull('ended_at')->count())->toBe(2);

    ($this->decide)(['pcs' => null])->assertOk()->assertJsonPath('data.units.0.price', null)->assertJsonPath('data.units.2.price', '20900.000000');
    // Ni gratuit, ni dans une unite dont on ignore le contenu
    ($this->decide)(['pcs' => '0'])->assertJsonValidationErrorFor('prices.0.price');
    ($this->decide)(['box' => '100'])->assertJsonValidationErrorFor('prices.0.price');

    $this->company->get('activity')->assertOk()->assertJsonPath('data.0.type', 'price')->assertJsonPath('data.0.label', 'Montre');
});

test('la base refuse deux prix en vigueur pour la meme unite', function () {
    ($this->decide)(['pcs' => '550'])->assertOk();
    $row = (array) DB::table('product_prices')->first();

    expect(fn () => DB::table('product_prices')->insert([...$row, 'id' => (string) Str::uuid()]))->toThrow(Illuminate\Database\UniqueConstraintViolationException::class);
});

test('la liste montre d\'abord ce qui se vend a perte, puis sous la marge visee, puis sans prix', function () {
    $states = fn (string $query = '') => collect($this->company->get("prices?{$query}")->assertOk()->json('data'))->pluck('state', 'product.name')->all();
    $cheap = boxedProduct($this->company, ['name' => 'Bracelet']);
    stocked($this->company, $cheap, '10', '100');
    expect($states())->toBe(['Bracelet' => 'missing', 'Montre' => 'missing']);

    $this->company->put("products/{$cheap}/prices", ['prices' => [['unit_id' => unit('pcs'), 'price' => '150']]])->assertOk();
    // Le carton brade l'emporte : 14 000 pour 40 pieces, soit 350 la piece qui en coute 365,625
    ($this->decide)(['pcs' => '550', 'ctn' => '14000'])->assertOk();
    expect($states())->toBe(['Montre' => 'loss', 'Bracelet' => 'ok']);

    // Meme prix, marge visee plus haute : 33,33 % ne suffisent plus
    $this->company->put('price-settings', ['target_margin' => '40'])->assertOk()->assertJsonPath('data.rounding', 'nearest_50');
    expect($states())->toBe(['Montre' => 'loss', 'Bracelet' => 'low'])
        ->and($states('state=low'))->toBe(['Bracelet' => 'low'])
        ->and($states('search=mont'))->toBe(['Montre' => 'loss']);
    $this->company->get('prices?state=review')->assertJsonPath('counts', ['missing' => 0, 'loss' => 1, 'low' => 1])->assertJsonPath('data.0.prices.*.symbol', ['pcs', 'ctn'])
        ->assertJsonPath('data.0.margin_percentage', '-4.464286');
});

test('une variante a son cout et ses prix ; sans prix a elle, elle prend ceux du produit', function () {
    $product = boxedProduct($this->company, ['name' => 'Sac', 'variants' => [['name' => 'Rouge'], ['name' => 'Bleu']]]);
    $variants = collect($this->company->get("products/{$product}")->json('data.variants'))->pluck('id', 'name');
    ordered($this->company, $product, '10', '200', ['variant_id' => $variants['Rouge']]);
    $price = fn (?string $variant, string $value) => $this->company->put("products/{$product}/prices", ['variant_id' => $variant, 'prices' => [['unit_id' => unit('pcs'), 'price' => $value]]])->assertOk();
    $hint = fn (string $variant) => $this->company->get("sales/hint?product_id={$product}&variant_id={$variant}")->assertOk()->json('data.prices');

    $price(null, '300');
    expect($hint($variants['Rouge']))->toBe([['unit_id' => unit('pcs'), 'price' => '300.000000']]);
    $price($variants['Rouge'], '350');
    expect($hint($variants['Rouge'])[0]['price'])->toBe('350.000000')->and($hint($variants['Bleu'])[0]['price'])->toBe('300.000000');

    $rows = collect($this->company->get('prices?search=sac')->assertJsonPath('meta.total', 2)->json('data'))->keyBy('variant.name');
    expect($rows['Rouge'])->unit_cost_dzd->toBe('200.000000')->state->toBe('ok')
        ->and($rows['Bleu'])->unit_cost_dzd->toBeNull()->state->toBe('ok');
    $this->company->get("products/{$this->watch}/prices?variant_id={$variants['Rouge']}")->assertNotFound();
});

test('chaque role ne voit et ne decide que ce que ses droits permettent', function () {
    foreach (['owner' => 200, 'admin' => 200, 'manager' => 200, 'accountant' => 403, 'staff' => 403] as $role => $status) {
        ($this->decide)(['pcs' => '550'], [], $role)->assertStatus($status);
        $this->company->put('price-settings', ['target_margin' => '30'], $role)->assertStatus($status);
    }
    foreach (['prices', "products/{$this->watch}/prices"] as $path) {
        $this->company->get($path, 'accountant')->assertOk();
        $this->company->get($path, 'staff')->assertForbidden();
    }
    // Qui vend voit le prix de vente, jamais le cout
    $hint = $this->company->get("sales/hint?product_id={$this->watch}", 'staff')->assertOk()->assertJsonPath('data.prices.0.price', '550.000000');
    expect($hint->content())->not->toContain('cost');
});

test('une autre entreprise ne voit ni ne change rien', function () {
    $other = Company::create();
    ($this->decide)(['pcs' => '550'])->assertOk();

    $other->get('prices')->assertOk()->assertJsonPath('meta.total', 0);
    $other->get("products/{$this->watch}/prices")->assertNotFound();
    $other->put("products/{$this->watch}/prices", ['prices' => [['unit_id' => unit('pcs'), 'price' => '1']]])->assertNotFound();
    $other->put('price-settings', ['target_margin' => '50'])->assertOk();
    $this->company->get('prices')->assertJsonPath('settings.target_margin', '30');
    expect(DB::table('product_prices')->value('price'))->toBe('550.000000');
});
