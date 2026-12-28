<?php

use App\Models\CurrencyExchange;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    subscribe($this->company, 'pro'); // le carnet de change n'est pas dans l'offre gratuite
    $this->rate = fn (string $code, string $rate, string $date, string $type = 'official', array $extra = []) => $this->company->post('exchange-rates', [
        'currency_id' => currency($code), 'rate_type' => $type, 'rate' => $rate, 'rate_date' => $date, ...$extra,
    ])->assertCreated();
    $this->trip = fn (array $data = []) => $this->company->post('trips', [
        'name' => 'Voyage', 'destination_country' => 'TR', 'currency_id' => currency('EUR'), ...$data,
    ])->assertCreated()->json('data.id');
    $this->suggest = fn (string $code, ?string $trip, string $date = '2026-12-20') => $this->company
        ->get('exchange-rates/suggest?currency_id=' . currency($code) . "&date={$date}" . ($trip ? "&trip_id={$trip}" : ''))->assertOk()->json('data');
});

function exchange(Company $company, array $data = [], string $as = 'owner')
{
    return $company->post('currency-exchanges', [
        'exchange_date' => '2026-12-10', 'paid_amount' => '25000',
        'received_currency_id' => currency('EUR'), 'received_amount' => '100', ...$data,
    ], $as);
}

test('25 000 DZD pour 100 EUR : taux effectif 250, surcout de 1 000 DZD soit 4,17 % face a 240', function () {
    ($this->rate)('EUR', '240', '2026-12-09');

    exchange($this->company, ['provider' => 'Bureau'])->assertCreated()
        ->assertJsonPath('data.code', 'EXC-0001')
        ->assertJsonPath('data.paid_rate', '1.00000000')
        ->assertJsonPath('data.amount_dzd', '25000.000000')
        ->assertJsonPath('data.effective_rate', '250.00000000')
        ->assertJsonPath('data.official_rate', '240.00000000')
        ->assertJsonPath('data.cost', ['amount' => '1000.000000', 'percent' => '4.17']);

    // Le taux paye sert aussitot dans les conversions
    $this->company->get('exchange-rates/convert?amount=10&from=' . currency('EUR') . '&to=' . currency('DZD'))
        ->assertOk()->assertJsonPath('data.result', '2500.000000');
});

test('un taux officiel saisi plus tard ne change pas une operation passee', function () {
    $id = exchange($this->company)->assertCreated()->assertJsonPath('data.cost', null)->json('data.id');
    ($this->rate)('EUR', '240', '2026-12-10');
    $this->company->get("currency-exchanges/{$id}")->assertJsonPath('data.official_rate', null);

    // Il peut etre complete a la main ; les montants, jamais
    $this->company->put("currency-exchanges/{$id}", ['official_rate' => '245', 'received_amount' => '1', 'paid_amount' => '1'])->assertOk()
        ->assertJsonPath('data.cost.amount', '500.000000')
        ->assertJsonPath('data.received_amount', '100.000000')
        ->assertJsonPath('data.paid_amount', '25000.000000');
});

test('changer des euros contre des livres garde le vrai cout en dinars', function () {
    $trip = ($this->trip)();
    exchange($this->company, ['trip_id' => $trip])->assertCreated();                                               // 100 EUR a 250
    exchange($this->company, ['trip_id' => $trip, 'paid_amount' => '52000', 'received_amount' => '200'])->assertCreated(); // 200 EUR a 260

    // 77 000 / 300 = 256,66666667 DZD l'euro ; 150 EUR contre 7 700 TRY = 5 DZD la livre
    exchange($this->company, [
        'trip_id' => $trip, 'paid_currency_id' => currency('EUR'), 'paid_amount' => '150',
        'received_currency_id' => currency('TRY'), 'received_amount' => '7700',
    ])->assertCreated()
        ->assertJsonPath('data.paid_rate', '256.66666667')
        ->assertJsonPath('data.amount_dzd', '38500.000000') // 150 x 256,66666667 = 38 500,0000005, arrondi au pair
        ->assertJsonPath('data.effective_rate', '5.00000000');

    expect(($this->suggest)('TRY', $trip))->toMatchArray(['rate' => '5.00000000', 'origin' => 'trip_exchanges']);
});

test('sans valeur connue pour la devise remise, l\'operation est refusee', function () {
    $data = ['paid_currency_id' => currency('USD'), 'paid_amount' => '100', 'received_amount' => '90'];

    exchange($this->company, $data)->assertStatus(422)->assertJsonPath('error.code', 'RATE_MISSING');
    exchange($this->company, [...$data, 'paid_rate' => '225'])->assertCreated()->assertJsonPath('data.effective_rate', '250.00000000');
});

test('le taux propose suit l\'ordre : argent change pendant le voyage, taux du voyage, taux general', function () {
    $trip = ($this->trip)();
    expect(($this->suggest)('EUR', $trip))->toMatchArray(['rate' => null, 'origin' => null]);

    ($this->rate)('EUR', '245', '2026-12-01', 'actual');
    expect(($this->suggest)('EUR', $trip))->toMatchArray(['rate' => '245.00000000', 'origin' => 'workspace']);

    ($this->rate)('EUR', '248', '2026-12-01', 'custom', ['trip_id' => $trip]);
    expect(($this->suggest)('EUR', $trip))->toMatchArray(['rate' => '248.00000000', 'origin' => 'trip_rate'])
        ->and(($this->suggest)('EUR', null))->toMatchArray(['rate' => '245.00000000', 'origin' => 'workspace']); // le taux du voyage n'en sort pas

    exchange($this->company, ['trip_id' => $trip])->assertCreated();
    exchange($this->company, ['trip_id' => $trip, 'paid_amount' => '78000', 'received_amount' => '300'])->assertCreated();
    expect(($this->suggest)('EUR', $trip))->toMatchArray(['rate' => '257.50000000', 'origin' => 'trip_exchanges']) // 103 000 / 400
        ->and(($this->suggest)('EUR', $trip, '2026-12-09')['origin'])->toBe('trip_rate') // avant le change
        ->and(($this->suggest)('EUR', null)['rate'])->toBe('245.00000000')
        ->and(($this->suggest)('DZD', $trip)['rate'])->toBe('1.00000000');

    $current = collect($this->company->get('exchange-rates/current')->json('data'))->firstWhere('currency.code', 'EUR');
    expect($current['rate']['rate'])->toBe('245.00000000');
});

test('annuler une operation retire son taux, sans rien effacer', function () {
    ($this->rate)('EUR', '245', '2026-12-01', 'actual');
    $id = exchange($this->company)->json('data.id');
    $rate = collect($this->company->get('exchange-rates')->json('data'))->firstWhere('from_operation', true);
    expect($rate['rate'])->toBe('250.00000000')->and($rate['source'])->toBe('EXC-0001');

    $this->company->delete("exchange-rates/{$rate['id']}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    $this->company->post("currency-exchanges/{$id}/cancel", [])->assertJsonValidationErrorFor('reason');
    $this->company->post("currency-exchanges/{$id}/cancel", ['reason' => 'Montant faux'], 'accountant')->assertOk()
        ->assertJsonPath('data.cancel_reason', 'Montant faux')
        ->assertJsonPath('data.cancelled_by', $this->company->members['accountant']->name);
    $this->company->post("currency-exchanges/{$id}/cancel", ['reason' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
    $this->company->put("currency-exchanges/{$id}", ['notes' => 'x'])->assertNotFound();

    expect(($this->suggest)('EUR', null)['rate'])->toBe('245.00000000');
    $this->company->get('currency-exchanges')->assertJsonPath('meta.total', 1);
    $this->company->get('currency-exchanges/summary')->assertJsonPath('data', []);
    $this->company->get('exchange-rates')->assertJsonPath('meta.total', 1);
    $this->company->delete("currency-exchanges/{$id}")->assertStatus(405); // aucune route de suppression
});

test('un voyage annule n\'accepte plus d\'operation, un voyage termine en accepte encore', function () {
    $trip = ($this->trip)();
    $status = fn (string $status) => $this->company->put("trips/{$trip}/status", ['status' => $status])->assertOk();

    $status('in_progress');
    $status('completed');
    exchange($this->company, ['trip_id' => $trip])->assertCreated();
    $status('in_progress');
    $status('cancelled');
    exchange($this->company, ['trip_id' => $trip])->assertStatus(409)->assertJsonPath('error.code', 'TRIP_CANCELLED');
    $this->company->post('exchange-rates', ['trip_id' => $trip, 'currency_id' => currency('EUR'), 'rate_type' => 'custom', 'rate' => '1', 'rate_date' => '2026-12-01'])
        ->assertStatus(409);
    $this->company->get("currency-exchanges?trip_id={$trip}")->assertJsonPath('meta.total', 1); // l'historique reste
});

test('le resume donne le taux moyen et le cout du change par devise', function () {
    ($this->rate)('EUR', '240', '2026-12-05');
    $trip = ($this->trip)();
    exchange($this->company, ['exchange_date' => '2026-12-04']); // aucun taux officiel ce jour-la
    exchange($this->company, ['trip_id' => $trip]);
    exchange($this->company, ['trip_id' => $trip, 'paid_amount' => '51000', 'received_amount' => '200']);
    exchange($this->company, ['received_currency_id' => currency('USD'), 'paid_amount' => '23000', 'exchange_date' => '2026-12-11']);

    $this->company->get('currency-exchanges/summary')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.currency', 'EUR')
        ->assertJsonPath('data.0.operations', 3)
        ->assertJsonPath('data.0.received_amount', '400.000000')
        ->assertJsonPath('data.0.amount_dzd', '101000.000000')
        ->assertJsonPath('data.0.average_rate', '252.50000000')
        ->assertJsonPath('data.0.cost', ['amount' => '4000.000000', 'percent' => '5.56']) // 76 000 - 300 x 240 ; 4 000 / 72 000
        ->assertJsonPath('data.0.without_official', 1)
        ->assertJsonPath('data.1.cost', null);
    $this->company->get("currency-exchanges/summary?trip_id={$trip}")->assertJsonPath('data.0.average_rate', '253.33333333');
});

test('les saisies impossibles sont refusees', function (array $data, string $field) {
    $data = array_map(fn ($v) => is_string($v) && strlen($v) === 3 && ctype_upper($v) ? currency($v) : $v, $data);
    exchange($this->company, $data)->assertStatus(422)->assertJsonValidationErrorFor($field);
    expect(CurrencyExchange::withoutGlobalScopes()->count())->toBe(0);
})->with([
    'montant nul' => [['paid_amount' => '0'], 'paid_amount'],
    'montant negatif' => [['received_amount' => '-5'], 'received_amount'],
    'dinar recu' => [['received_currency_id' => 'DZD'], 'received_currency_id'],
    'meme devise' => [['paid_currency_id' => 'EUR'], 'received_currency_id'],
    'date future' => [['exchange_date' => '2099-01-01'], 'exchange_date'],
    'taux irrealiste' => [['paid_amount' => '999999999999', 'received_amount' => '0.000001'], 'received_amount'],
    'taux nul' => [['paid_amount' => '0.000001', 'received_amount' => '999999999999'], 'received_amount'],
]);

test('chaque role a les droits prevus sur le carnet de change', function (string $role, int $read, int $create, int $cancel) {
    $id = exchange($this->company)->json('data.id');

    expect($this->company->get('currency-exchanges', $role)->status())->toBe($read)
        ->and($this->company->get('currency-exchanges/summary', $role)->status())->toBe($read)
        ->and($this->company->get('exchange-rates/suggest?currency_id=' . currency('EUR'), $role)->status())->toBe($read)
        ->and(exchange($this->company, [], $role)->status())->toBe($create)
        ->and($this->company->put("currency-exchanges/{$id}", ['notes' => 'x'], $role)->status())->toBe($cancel)
        ->and($this->company->post("currency-exchanges/{$id}/cancel", ['reason' => 'x'], $role)->status())->toBe($cancel);
})->with([
    ['owner', 200, 201, 200],
    ['admin', 200, 201, 200],
    ['manager', 200, 201, 200],
    ['staff', 200, 403, 403],
    ['accountant', 200, 201, 200],
]);

test('le carnet et les voyages d\'une entreprise restent invisibles d\'une autre', function () {
    $trip = ($this->trip)();
    $id = exchange($this->company, ['trip_id' => $trip])->json('data.id');
    $other = Company::create();
    subscribe($other, 'pro');

    $other->get('currency-exchanges')->assertJsonPath('meta.total', 0);
    $other->get('currency-exchanges/summary')->assertJsonPath('data', []);
    $other->get("currency-exchanges/{$id}")->assertNotFound();
    $other->put("currency-exchanges/{$id}", ['notes' => 'x'])->assertNotFound();
    $other->post("currency-exchanges/{$id}/cancel", ['reason' => 'x'])->assertNotFound();
    $other->get("currency-exchanges?trip_id={$trip}")->assertJsonValidationErrorFor('trip_id');
    exchange($other, ['trip_id' => $trip])->assertJsonValidationErrorFor('trip_id');
    $other->get('exchange-rates/suggest?currency_id=' . currency('EUR') . "&trip_id={$trip}")->assertJsonValidationErrorFor('trip_id');
    $other->get('exchange-rates/suggest?currency_id=' . currency('EUR'))->assertJsonPath('data.rate', null);
    exchange($other)->assertCreated()->assertJsonPath('data.code', 'EXC-0001'); // numerotation propre a chaque espace

    expect(fn () => DB::table('currency_exchanges')->where('workspace_id', $other->workspace->id)->update(['trip_id' => $trip]))
        ->toThrow(QueryException::class, 'currency_exchanges_trip_id_workspace_id_foreign');
});
