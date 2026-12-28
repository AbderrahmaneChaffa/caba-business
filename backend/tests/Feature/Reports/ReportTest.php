<?php

use App\Models\AuditLog;
use App\Reports\ReportCatalog;
use App\Services\ReportFile;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use OpenSpout\Reader\XLSX\Reader;

require_once __DIR__ . '/../Sales/helpers.php';

const EVERYTHING = 'from=2000-01-01&to=2026-12-31';

/** Une activite complete : deux voyages, des devises, des retours, des frais tardifs, des pertes, des paiements. */
function fullActivity(Company $company): object
{
    $trips = [];
    foreach (['Istanbul' => 'TR', 'Yiwu' => 'CN'] as $name => $country) {
        $trips[$name] = $company->post('trips', ['name' => $name, 'destination_country' => $country, 'currency_id' => currency('EUR')])->assertCreated()->json('data.id');
    }
    $company->post('currency-exchanges', ['trip_id' => $trips['Istanbul'], 'exchange_date' => '2026-11-02', 'paid_amount' => '25000', 'received_currency_id' => currency('EUR'), 'received_amount' => '100', 'official_rate' => '240'])->assertCreated();
    $watch = boxedProduct($company);
    $strap = boxedProduct($company, ['name' => 'Bracelet']);
    $supplier = supplier($company, 'Saatci');

    $first = stocked($company, $watch, '30', '100', '2026-11-05', ['order_date' => '2026-11-01', 'trip_id' => $trips['Istanbul'], 'supplier_id' => $supplier]);
    stocked($company, $watch, '30', '110', '2026-12-05', ['order_date' => '2026-12-01', 'trip_id' => $trips['Yiwu'], 'supplier_id' => $supplier]);
    stocked($company, $strap, '7', '33.333333', '2026-12-06', ['order_date' => '2026-12-01']);

    $karim = customer($company, 'Karim');
    $lina = customer($company, 'Lina');
    // Une vente a cheval sur les deux lots, avec livraison et taxe
    $big = sale($company, ['customer_id' => $karim, 'sale_date' => '2026-12-10', 'shipping_cost' => '300', 'tax_amount' => '19', 'discount_amount' => '10', 'items' => [
        ['product_id' => $watch, 'quantity' => '40'], ['product_id' => $strap, 'quantity' => '3', 'unit_price' => '70'],
    ], 'payment' => cash('2000')])->assertCreated()->json('data');
    sale($company, ['customer_id' => $lina, 'sale_date' => '2026-11-20', 'due_date' => '2026-11-25', 'items' => [['product_id' => $watch, 'quantity' => '5']]])->assertCreated();
    sale($company, ['customer_id' => null, 'sale_date' => '2026-12-12', 'items' => [['product_id' => $watch, 'quantity' => '1']], 'payment' => cash('150')])->assertCreated();
    foreach ([['0', '4', true], ['0', '1', false], ['1', '1', true]] as [$line, $quantity, $restock]) {
        $company->post("sales/{$big['id']}/returns", ['return_date' => '2026-12-15', 'reason' => 'defective', 'items' => [['sale_item_id' => $big['items'][$line]['id'], 'quantity' => $quantity, 'restock' => $restock]]])->assertCreated();
    }
    // Des frais connus apres coup, des frais generaux, des pertes
    expense($company, ['purchase_id' => $first, 'trip_id' => $trips['Istanbul'], 'amount' => '1000', 'expense_date' => '2026-12-14', 'expense_category_id' => category('transport-shipping')])->assertCreated();
    expense($company, ['amount' => '500', 'allocation_type' => 'none', 'expense_date' => '2026-11-14'])->assertCreated();
    adjust($company, $strap, ['quantity' => '2', 'adjustment_date' => '2026-12-16'])->assertCreated();
    $company->post("purchases/{$first}/payments", ['payment_method_id' => cash('1')['payment_method_id'], 'currency_id' => currency('DZD'), 'amount' => '1200', 'payment_date' => '2026-12-18'])->assertCreated();

    return (object) compact('trips', 'watch', 'strap', 'supplier', 'first', 'karim', 'lina', 'big');
}

/** Colonnes qui s'additionnent. */
function additive(array $report): array
{
    return array_values(array_filter(array_column($report['columns'], 'key'), fn (string $key) => array_key_exists($key, $report['totals'])
        && in_array(collect($report['columns'])->firstWhere('key', $key)['type'], ['money'], true)));
}

function totalOf(array $rows, string $key): string
{
    return (string) array_reduce($rows, fn (BigDecimal $sum, array $row) => $sum->plus($row['values'][$key] ?? 0), BigDecimal::zero())->toScale(6);
}

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    subscribe($this->company, 'pro'); // le carnet de change n'est pas dans l'offre gratuite
    $this->withHeader('Accept-Language', 'fr');
    $this->report = function (string $path, string $as = 'owner') {
        // Des dizaines de lectures de suite : la limite par minute a son propre test
        Cache::flush();

        return $this->company->get("reports/{$path}", $as)->assertOk()->json();
    };
});

test('chaque total se retrouve en ouvrant ses lignes, puis les operations', function () {
    $activity = fullActivity($this->company);
    $opened = 0;

    foreach (['sales', 'purchases', 'expenses', 'cash', 'exchange', 'corrections', 'stock', 'receivables', 'payables'] as $key) {
        $detail = ($this->report)("{$key}?group=operation&per_page=100&" . EVERYTHING);
        expect($detail['data'])->not->toBeEmpty("{$key} est vide");

        foreach (array_column($detail['report']['groups'], 'key') as $group) {
            $report = ($this->report)("{$key}?group={$group}&per_page=100&" . EVERYTHING);

            foreach (additive($report) as $column) {
                expect(totalOf($report['data'], $column))->toBe(BigDecimal::of($report['totals'][$column] ?? 0)->toScale(6)->__toString(), "{$key} par {$group} : {$column}");
                // Le meme montant, quel que soit le regroupement
                isset($detail['totals'][$column]) && expect($report['totals'][$column])->toBe($detail['totals'][$column], "{$key} par {$group} : total {$column}");
            }
            if (in_array($group, ['operation', 'line'], true)) {
                continue;
            }
            foreach ($report['data'] as $row) {
                $value = $row['filter'][$group];
                $filter = $group === 'month' ? "from={$value}-01&to=" . date('Y-m-t', strtotime("{$value}-01")) : "{$group}={$value}&" . EVERYTHING;
                $inside = ($this->report)("{$key}?group=operation&{$filter}");
                foreach (array_intersect(additive($report), additive($inside)) as $column) {
                    expect($inside['totals'][$column])->toBe($row['values'][$column], "{$key} par {$group} : ouverture de {$row['values']['label']}, {$column}");
                }
                $opened++;
            }
        }
    }
    expect($opened)->toBeGreaterThan(30);
});

test('les rapports disent la meme chose que les ecrans dont ils viennent', function () {
    $activity = fullActivity($this->company);
    $total = fn (string $path) => ($this->report)($path . (str_contains($path, '?') ? '&' : '?') . EVERYTHING)['totals'];
    $profit = $this->company->get('profitability?from=2026-01-01&to=2026-12-31')->json('data.total');
    $result = ($this->report)('result?from=2026-01-01&to=2026-12-31');

    // Le resultat, puis chaque colonne ouverte
    expect($result['totals'])->revenue->toBe($profit['revenue'])->net_profit->toBe($profit['net_profit'])
        ->and($sales = $total('sales'))->revenue->toBe($profit['revenue'])->cost->toBe($profit['cost_of_goods'])->late_costs->toBe($profit['late_costs'])
        ->and($profit['late_costs'])->not->toBe('0.000000')
        ->and($total('corrections')['loss'])->toBe($profit['stock_losses'])->not->toBe('0.000000')
        ->and($total('expenses'))->general->toBe($profit['other_expenses'])->amount_dzd->toBe('1500.000000')
        ->and($total('cash'))->net->toBe($profit['cash_flow'])->received->toBe('2150.000000')->paid->toBe('2700.000000')
        ->and(collect($result['columns'])->pluck('opens', 'key')->filter()->all())->toBe(['revenue' => 'sales', 'cost_of_goods' => 'sales', 'late_costs' => 'sales', 'stock_losses' => 'corrections', 'other_expenses' => 'expenses']);

    // Facture : taxe et livraison comprises, comme le tableau de bord
    $dashboard = $this->company->get('dashboard')->json('overview');
    expect($sales['invoiced'])->toBe($dashboard['revenue']['total'])->and(BigDecimal::of($sales['invoiced'])->minus($sales['revenue'])->isPositive())->toBeTrue()
        ->and($total('purchases')['amount_dzd'])->toBe($dashboard['purchases']['total'])
        ->and($total('receivables')['balance'])->toBe($dashboard['receivable']['total'])
        ->and($total('stock')['value'])->toBe($this->company->get('inventory/valuation')->json('data.total_dzd'));

    // Un voyage : ses colonnes s'ouvrent sur les rapports du meme voyage
    $trips = collect(($this->report)('trips')['data'])->keyBy('values.trip');
    foreach ($activity->trips as $name => $id) {
        expect($trips[$name]['filter'])->toBe(['trip' => $id])
            ->and($total("purchases?trip={$id}")['amount_dzd'])->toBe($trips[$name]['values']['purchase_costs'])
            ->and($total("expenses?group=operation&trip={$id}")['amount_dzd'] ?? '0.000000')->toBe($trips[$name]['values']['expenses'])
            ->and($total("sales?group=operation&trip={$id}")['revenue'])->toBe($trips[$name]['values']['revenue']);
    }
    // Par produit, frais tardifs compris, comme la rentabilite
    $products = collect($this->company->get('profitability/products?from=2026-01-01&to=2026-12-31')->json('data'))->keyBy('product.name');
    foreach (($this->report)('sales?group=product&' . EVERYTHING)['data'] as $row) {
        expect($row['values'])->profit->toBe($products[$row['values']['label']]['gross_profit'])->margin->toBe($products[$row['values']['label']]['margin_percentage'])->quantity->toBe($products[$row['values']['label']]['quantity']);
    }
    // Retard compte comme sur la page des creances
    $owed = $this->company->get('customers/receivables')->json();
    $row = collect(($this->report)('receivables')['data'])->firstWhere('values.label', 'Lina');
    expect($row['values'])->balance->toBe('750.000000')->late_60->toBe('750.000000')->late_30->toBe('0.000000')->and(json_encode($owed))->toContain('750.000000');
});

test('un releve de compte part du solde precedent et finit sur ce que doit le client', function () {
    $activity = fullActivity($this->company);
    $balance = $this->company->get("customers/{$activity->karim}")->json('data.balance');
    $all = ($this->report)("statement?customer={$activity->karim}&" . EVERYTHING);

    expect(array_column(array_column($all['data'], 'values'), 'kind'))->toBe(['Vente', 'Paiement', 'Retour', 'Retour', 'Retour'])
        ->and(end($all['data'])['values']['balance'])->toBe($balance)->and($all['totals']['balance'])->toBe($balance)
        ->and($all['report']['filters'][0]['name'])->toBe('Karim');

    $late = ($this->report)("statement?customer={$activity->karim}&from=2026-12-15&to=2026-12-31");
    expect($late['data'][0]['values'])->kind->toBe('Solde précédent')->debit->toBe($all['data'][1]['values']['balance'])->and($late['data'][0]['record'])->toBeNull()
        ->and(end($late['data'])['values']['balance'])->toBe($balance)
        // La deuxieme page continue le meme solde
        ->and(($this->report)("statement?customer={$activity->karim}&per_page=2&page=2&" . EVERYTHING)['data'][0]['values']['balance'])->toBe($all['data'][2]['values']['balance']);

    $this->company->get('reports/statement')->assertJsonValidationErrorFor('customer');
});

test('chaque role ne voit que les rapports de ce qu\'il a le droit de lire', function () {
    fullActivity($this->company);
    $keys = fn (string $as) => array_column($this->company->get('reports', $as)->assertOk()->json('data'), 'key');
    $daily = ['sales', 'purchases', 'expenses', 'exchange', 'corrections', 'receivables', 'payables', 'statement', 'stock', 'customers'];

    expect($keys('owner'))->toBe(ReportCatalog::keys())->and($keys('admin'))->toBe(ReportCatalog::keys())->and($keys('manager'))->toBe(ReportCatalog::keys())
        ->and($keys('accountant'))->toBe(['result', 'trips', 'cash', ...$daily])
        ->and($keys('staff'))->toBe([...$daily, 'suppliers', 'products']);

    foreach (['result', 'trips', 'cash'] as $key) {
        $this->company->get("reports/{$key}", 'staff')->assertForbidden();
    }
    $this->company->get('reports/suppliers', 'accountant')->assertForbidden();
    $this->company->get('reports/inconnu')->assertNotFound();

    // Sans le droit de voir les couts : ni colonne, ni total, ni tri qui les trahisse
    foreach (['sales' => ['cost', 'late_costs', 'profit', 'margin'], 'stock' => ['value', 'unit_cost'], 'corrections' => ['loss']] as $key => $hidden) {
        $seen = ($this->report)("{$key}?group=operation&sort=-{$hidden[0]}&" . EVERYTHING, 'staff');
        expect($seen['data'])->not->toBeEmpty()->and(array_intersect($hidden, [...array_column($seen['columns'], 'key'), ...array_keys($seen['totals']), ...array_keys($seen['data'][0]['values'])]))->toBe([]);
    }
    // Lire n'est pas emporter
    $this->company->get('reports/sales/export?format=xlsx', 'staff')->assertForbidden();
    $this->company->get('reports/export', 'staff')->assertForbidden();
    // Un role sans rapports n'en voit aucun
    DB::table('role_has_permissions')->whereIn('permission_id', DB::table('permissions')->where('name', 'view_reports')->pluck('id'))->delete();
    Cache::flush();
    $this->company->get('reports', 'staff')->assertForbidden();
    $this->company->get('reports/sales', 'staff')->assertForbidden();
});

test('un rapport ne contient jamais rien d\'une autre entreprise', function () {
    $activity = fullActivity($this->company);
    $other = Company::create();

    foreach (ReportCatalog::keys() as $key) {
        $path = "reports/{$key}?" . EVERYTHING . ($key === 'statement' ? '&customer=' . customer($other, 'Voisin') : ($key === 'result' ? '&from=2026-01-01' : ''));
        $report = $other->get($path)->assertOk()->json();
        expect(json_encode([$report['data'], $report['totals']]))->not->toContain('Karim', 'Montre', 'Istanbul', 'Saatci', 'SAL-', 'PUR-')
            ->and(collect($report['totals'])->filter(fn ($value) => is_string($value) && !BigDecimal::of($value)->isZero()))->toBeEmpty();
    }
    // L'identifiant d'une fiche etrangere n'existe pas ici, ni dans un fichier
    foreach (["sales?customer={$activity->karim}", "sales?product={$activity->watch}", "purchases?trip={$activity->trips['Yiwu']}", "statement?customer={$activity->karim}"] as $path) {
        $other->get("reports/{$path}")->assertNotFound();
    }
    $other->get("reports/statement/export?format=pdf&customer={$activity->karim}")->assertNotFound();
    // Ni l'adresse d'un autre espace
    test()->actingAs($other->members['owner']->fresh())->getJson("/api/v1/workspaces/{$this->company->workspace->id}/reports/sales")->assertForbidden();
});

test('un classeur reprend le rapport, sans jamais executer une saisie', function () {
    $product = boxedProduct($this->company);
    stocked($this->company, $product, '100', '100');
    sale($this->company, ['customer_id' => customer($this->company, '=HYPERLINK("http://exemple.test")'), 'items' => [['product_id' => $product, 'quantity' => '3']]])->assertCreated();
    sale($this->company, ['customer_id' => customer($this->company, 'زبون'), 'items' => [['product_id' => $product, 'quantity' => '2']]])->assertCreated();

    $read = function ($response) {
        $reader = new Reader();
        $reader->open($response->assertOk()->baseResponse->getFile()->getPathname());
        $sheets = [];
        foreach ($reader->getSheetIterator() as $sheet) {
            foreach ($sheet->getRowIterator() as $row) {
                $sheets[$sheet->getName()][] = $row->toArray();
            }
        }

        return $sheets;
    };
    $response = $this->company->get('reports/sales/export?format=xlsx&group=customer');
    $file = $response->baseResponse->getFile()->getPathname();
    $sheets = $read($response);
    expect(array_keys($sheets))->toBe(['Ventes', 'Informations'])
        ->and($sheets['Ventes'][0])->toBe(['Client', 'Opérations', 'Ventes (DA)', 'Facturé, taxe et livraison comprises (DA)', 'Coût (DA)', 'Frais arrivés après la vente (DA)', 'Bénéfice (DA)', 'Marge'])
        ->and($sheets['Ventes'][1])->toBe(['=HYPERLINK("http://exemple.test")', 1, 450, 450, 300, 0, 150, 0.33333333])
        ->and($sheets['Ventes'][2][0])->toBe('زبون')->and($sheets['Ventes'][3])->toBe(['Total', 2, 750, 750, 500, 0, 250, 0.33333333])
        ->and($sheets['Informations'][1][0])->toBe($this->company->workspace->name);
    // Dans le fichier lui-meme, du texte et non une formule
    $zip = new ZipArchive();
    $zip->open($file);
    expect($zip->getFromName('xl/worksheets/sheet1.xml'))->not->toContain('<f>');
    $zip->close();

    // Toutes les donnees, une feuille par rapport et les articles en plus
    $all = $read($this->company->get('reports/export'));
    expect(array_keys($all))->toContain('Ventes', 'Ventes - articles', 'Achats - articles', 'Clients', 'Produits', 'Valeur du stock')->not->toContain('Relevé de compte client')
        ->and($all['Ventes - articles'])->toHaveCount(4)->and(array_column($all['Clients'], 0))->toContain('زبون');

    // Le journal dit qui a emporte quoi
    expect(AuditLog::where('event', 'exported')->where('workspace_id', $this->company->workspace->id)->get()->map(fn ($log) => [$log->user_id, $log->new_values['report'], $log->new_values['format']])->all())
        ->toEqualCanonicalizing([[$this->company->members['owner']->id, 'sales', 'xlsx'], [$this->company->members['owner']->id, 'all', 'xlsx']]);
    $log = $this->company->get('activity')->assertOk()->json('data.0');
    expect($log)->event->toBe('exported')->type->toBe('report')->label->toBe('Toutes mes données');
});

test('un rapport s\'imprime dans les trois langues', function () {
    $activity = fullActivity($this->company);

    foreach (['fr' => 'Relevé de compte client', 'ar' => null, 'en' => 'Customer statement'] as $language => $title) {
        $response = $this->withHeader('Accept-Language', $language)->company->get("reports/statement/export?format=pdf&customer={$activity->karim}&" . EVERYTHING)
            ->assertOk()->assertHeader('Content-Type', 'application/pdf');
        expect($response->getContent())->toStartWith('%PDF-');
    }
    $this->company->get('reports/sales/export?format=pdf&group=line&' . EVERYTHING)->assertOk();
    // Cinq fichiers par minute et par personne
    $this->company->get('reports/sales/export?format=pdf')->assertOk();
    $this->company->get('reports/sales/export?format=pdf')->assertTooManyRequests();
    $this->company->get('reports/sales/export?format=pdf', 'manager')->assertOk();
});

test('une demande impossible est refusee avant tout calcul', function () {
    $this->company->get('reports/sales?group=supplier')->assertJsonValidationErrorFor('group');
    $this->company->get('reports/sales?from=2026-12-02&to=2026-12-01')->assertJsonValidationErrorFor('to');
    $this->company->get('reports/result?from=2020-01-01&to=2026-12-01')->assertJsonValidationErrorFor('from');
    $this->company->get('reports/sales/export?format=exe')->assertJsonValidationErrorFor('format');
    $this->company->get('reports/sales?customer=1%27%20or%201=1')->assertNotFound();
    // Un tri inconnu n'arrive jamais jusqu'a la base
    $this->company->get('reports/sales?sort=revenue;drop%20table%20sales')->assertOk();
    // A defaut, les douze derniers mois
    expect(($this->report)('sales')['report'])->from->toBe('2026-01-01')->group->toBe('month');

    $rows = ReportFile::MAXIMUM['pdf'] + 1;
    $supplier = supplier($this->company);
    DB::table('suppliers')->insert(array_map(fn (int $i) => ['id' => Str::uuid(), 'workspace_id' => $this->company->workspace->id, 'code' => "X-{$i}", 'name' => "F {$i}", 'created_at' => now(), 'updated_at' => now()], range(1, $rows)));
    $this->company->get('reports/suppliers/export?format=pdf')->assertUnprocessable()->assertJsonPath('error.code', 'REPORT_TOO_LONG');
    $this->company->get('reports/suppliers/export?format=xlsx')->assertOk();
});
