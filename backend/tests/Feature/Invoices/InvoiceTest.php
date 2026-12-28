<?php

use App\Models\Invoice;
use App\Notifications\InvoiceSent;
use App\Support\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Sales/helpers.php';

beforeEach(function () {
    $this->travelTo('2026-12-27 10:00:00');
    Storage::fake('private');
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
    stocked($this->company, $this->product, '100', '100', '2026-12-01');
    $this->sold = fn (array $data = []) => sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '3']], ...$data])->assertCreated()->json('data');
    $this->issue = fn (array $data, string $as = 'owner') => $this->company->post('invoices', $data, $as);
    $this->returned = fn (array $sale, string $quantity) => $this->company->post("sales/{$sale['id']}/returns", [
        'return_date' => '2026-12-26', 'reason' => 'defective', 'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => $quantity]],
    ])->assertCreated()->json('data.returns');
});

test('les numeros se suivent, par entreprise et par annee, et ne se reprennent jamais', function () {
    foreach (['FAC-2026-0001', 'FAC-2026-0002'] as $number) {
        ($this->issue)(['sale_id' => ($this->sold)()['id']])->assertCreated()->assertJsonPath('data.number', $number)->assertJsonPath('data.invoice_date', '2026-12-27');
    }
    $sale = ($this->sold)();
    $invoice = ($this->issue)(['sale_id' => $sale['id']])->json('data');
    ($this->issue)(['sale_id' => $sale['id']])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_INVOICED');

    // Annulee, elle garde son numero ; la vente se facture a nouveau sous le suivant
    $this->company->post("invoices/{$invoice['id']}/cancel", [])->assertStatus(422);
    $this->company->post("invoices/{$invoice['id']}/cancel", ['reason' => 'Erreur de client'])->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.cancel_reason', 'Erreur de client');
    $this->company->post("invoices/{$invoice['id']}/cancel", ['reason' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
    ($this->issue)(['sale_id' => $sale['id']])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0004');

    // Une vente sans rapport avec la numerotation : l'autre entreprise commence a 1
    $other = Company::create();
    $theirs = boxedProduct($other);
    stocked($other, $theirs, '5', '100', '2026-12-01');
    $other->post('invoices', ['sale_id' => sale($other, ['items' => [['product_id' => $theirs]]])->json('data.id')])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0001');

    $this->travelTo('2027-01-04 10:00:00');
    ($this->issue)(['sale_id' => ($this->sold)()['id']])->assertCreated()->assertJsonPath('data.number', 'FAC-2027-0001');
    expect(Invoice::withoutGlobalScopes()->where('workspace_id', $this->company->workspace->id)->orderBy('issued_at')->orderBy('sequence')->pluck('number')->all())
        ->toBe(['FAC-2026-0001', 'FAC-2026-0002', 'FAC-2026-0003', 'FAC-2026-0004', 'FAC-2027-0001']);
});

test('un echec apres le calcul du numero ne laisse pas de trou', function () {
    $first = ($this->sold)();
    Invoice::creating(fn () => throw new RuntimeException('panne'));
    ($this->issue)(['sale_id' => $first['id']])->assertStatus(500);
    Invoice::flushEventListeners();
    Invoice::clearBootedModels();

    ($this->issue)(['sale_id' => $first['id']])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0001');
});

test('deux factures simultanees attendent leur tour : ni doublon, ni trou', function () {
    // Deux vraies connexions : les donnees doivent etre enregistrees, donc hors de la transaction du test
    config(['database.connections.first' => config('database.connections.pgsql'), 'database.connections.second' => config('database.connections.pgsql')]);
    $usual = DB::getDefaultConnection();
    DB::setDefaultConnection('first');
    app('auth')->forgetGuards();
    $company = Company::create();

    try {
        $product = boxedProduct($company);
        stocked($company, $product, '10', '100', '2026-12-01');
        $customer = customer($company);
        [$one, $two] = array_map(fn () => sale($company, ['customer_id' => $customer, 'items' => [['product_id' => $product]]])->json('data.id'), [1, 2]);

        DB::connection('first')->beginTransaction();
        $company->post('invoices', ['sale_id' => $one])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0001');

        DB::setDefaultConnection('second');
        DB::statement("SET lock_timeout = '300ms'");
        $company->post('invoices', ['sale_id' => $two])->assertStatus(500); // attend la premiere : le numero n'est pas lu trop tot

        DB::connection('first')->commit();
        $company->post('invoices', ['sale_id' => $two])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0002');
    } finally {
        while (DB::connection('first')->transactionLevel() > 0) {
            DB::connection('first')->rollBack();
        }
        DB::setDefaultConnection('first');
        forget($company);
        DB::purge('first');
        DB::purge('second');
        DB::setDefaultConnection($usual);
    }
});

test('une facture garde ce qui a ete imprime, meme si les fiches changent, et la base refuse d\'y toucher', function () {
    $this->company->put('invoice-settings', ['legal_name' => 'SARL Baraka Import', 'registry' => '16/00-1234567B25', 'footer' => 'Merci de votre confiance'])->assertOk();
    $customer = customer($this->company, 'Bazar Samir', ['address' => '12 rue des Oliviers', 'tax_id' => '000116001234567']);
    $sale = ($this->sold)(['customer_id' => $customer, 'discount_amount' => '50', 'tax_amount' => '20', 'due_date' => '2027-01-15']);
    $id = ($this->issue)(['sale_id' => $sale['id']])->assertJsonPath('data.total_amount', '420.000000')->json('data.id');

    $this->company->put('invoice-settings', ['legal_name' => 'Autre nom'])->assertOk();
    $this->company->put("customers/{$customer}", ['name' => 'Samir & Fils'])->assertOk();
    $this->company->put("products/{$this->product}", ['name' => 'Autre produit'])->assertOk();

    $content = Invoice::withoutGlobalScopes()->findOrFail($id)->content;
    expect($content['seller']['legal_name'])->toBe('SARL Baraka Import')
        ->and($content['seller']['registry'])->toBe('16/00-1234567B25')
        ->and($content['customer']['name'])->toBe('Bazar Samir')
        ->and($content['lines'][0]['name'])->not->toBe('Autre produit')
        ->and($content)->subtotal->toBe('450.000000')->discount->toBe('50.000000')->tax->toBe('20.000000')->total->toBe('420.000000')->due_date->toBe('2027-01-15');

    foreach (['update invoices set total_amount = 1', "update invoices set number = 'X'", "update invoices set content = '{}'", "update invoices set invoice_date = '2026-01-01'", 'delete from invoices'] as $statement) {
        expect(fn () => DB::transaction(fn () => DB::statement($statement)))->toThrow(Illuminate\Database\QueryException::class);
    }
});

test('une vente facturee ne se rouvre, ne s\'annule et ne change de client qu\'apres sa facture', function () {
    $sale = ($this->sold)();
    ($this->issue)(['sale_id' => $sale['id']])->assertCreated();
    $url = "sales/{$sale['id']}";
    $this->company->get($url)->assertJsonPath('data.invoice.number', 'FAC-2026-0001');

    foreach ([['status' => 'draft'], ['status' => 'cancelled', 'reason' => 'Erreur']] as $change) {
        $this->company->put("{$url}/status", $change)->assertStatus(409)->assertJsonPath('error.code', 'HAS_INVOICE');
    }
    $this->company->put($url, ['customer_id' => customer($this->company, 'Autre')])->assertStatus(409)->assertJsonPath('error.code', 'HAS_INVOICE');
    $this->company->put($url, ['due_date' => '2027-02-01'])->assertStatus(409);
    $this->company->put($url, ['customer_id' => $sale['customer_id'], 'due_date' => null, 'notes' => 'Livrer le matin'])->assertOk()->assertJsonPath('data.notes', 'Livrer le matin');
    $this->company->post("{$url}/payments", cash('450'))->assertCreated();

    $this->company->post('invoices/' . Invoice::withoutGlobalScopes()->value('id') . '/cancel', ['reason' => 'Erreur'])->assertOk();
    $this->company->get($url)->assertJsonPath('data.invoice', null);
});

test('un retour d\'une vente facturee donne un avoir, qui corrige la facture', function () {
    $sale = ($this->sold)();
    [$return] = ($this->returned)($sale, '1');
    ($this->issue)(['sale_return_id' => $return['id']])->assertStatus(409)->assertJsonPath('error.code', 'NOT_INVOICED');

    $invoice = ($this->issue)(['sale_id' => $sale['id'], 'language' => 'ar'])->json('data');
    $note = ($this->issue)(['sale_return_id' => $return['id']])->assertCreated()
        ->assertJsonPath('data.kind', 'credit_note')->assertJsonPath('data.number', 'AV-2026-0001')->assertJsonPath('data.total_amount', '150.000000')
        ->assertJsonPath('data.original.number', $invoice['number'])->assertJsonPath('data.language', 'ar')->json('data');
    ($this->issue)(['sale_return_id' => $return['id']])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_INVOICED');
    $this->company->get('invoices')->assertJsonPath('totals.count', 2)->assertJsonPath('totals.total_amount', '300.000000');
    $this->company->get("sales/{$sale['id']}")->assertJsonPath('data.returns.0.credit_note.number', 'AV-2026-0001');

    // Dans l'ordre : l'avoir, puis la facture ou le retour
    $this->company->post("invoices/{$invoice['id']}/cancel", ['reason' => 'x'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_CREDIT_NOTES');
    $this->company->post("sales/{$sale['id']}/returns/{$return['id']}/cancel", ['reason' => 'x'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_INVOICE');
    $this->company->post("invoices/{$note['id']}/cancel", ['reason' => 'x'])->assertOk();
    $this->company->post("sales/{$sale['id']}/returns/{$return['id']}/cancel", ['reason' => 'x'])->assertOk();
    ($this->issue)(['sale_return_id' => $return['id']])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
});

test('la date suit la vente et les numeros deja donnes', function () {
    [$one, $two] = [($this->sold)(), ($this->sold)()];
    ($this->issue)(['sale_id' => $one['id'], 'invoice_date' => '2026-12-22'])->assertStatus(422)->assertJsonValidationErrors(['invoice_date' => '23/12/2026']);
    ($this->issue)(['sale_id' => $one['id'], 'invoice_date' => '2026-12-28'])->assertStatus(422);
    ($this->issue)(['sale_id' => $one['id'], 'invoice_date' => '2026-12-25'])->assertCreated();
    ($this->issue)(['sale_id' => $two['id'], 'invoice_date' => '2026-12-24'])->assertStatus(422)->assertJsonValidationErrors(['invoice_date' => '25/12/2026']);
    ($this->issue)(['sale_id' => $two['id'], 'invoice_date' => '2026-12-25'])->assertCreated()->assertJsonPath('data.number', 'FAC-2026-0002');
});

test('seule une vente confirmee se facture ; un brouillon donne un devis, une vente un bon de livraison', function () {
    $draft = sale($this->company, ['status' => 'draft', 'items' => [['product_id' => $this->product]]])->json('data');
    $sold = ($this->sold)();
    ($this->issue)(['sale_id' => $draft['id']])->assertStatus(409)->assertJsonPath('error.code', 'SALE_NOT_CONFIRMED');
    ($this->issue)([])->assertStatus(422);

    $isPdf = fn ($response) => expect($response->assertOk()->assertHeader('Content-Type', 'application/pdf')->getContent())->toStartWith('%PDF-');
    foreach (['fr', 'ar', 'en'] as $language) {
        $isPdf($this->company->get("sales/{$draft['id']}/documents/quote?language={$language}"));
        $isPdf($this->company->get("sales/{$sold['id']}/documents/delivery_note?language={$language}", 'staff'));
    }
    $this->company->get("sales/{$sold['id']}/documents/quote")->assertStatus(409);
    $this->company->get("sales/{$draft['id']}/documents/delivery_note")->assertStatus(409);
    $this->company->get("sales/{$sold['id']}/documents/payslip")->assertNotFound();
    expect(Invoice::withoutGlobalScopes()->count())->toBe(0);
});

test('la premiere facture de l\'annee peut reprendre une numerotation commencee sur papier', function () {
    $this->company->get('invoice-settings')->assertOk()->assertJsonPath('data.next_number', 'FAC-2026-0001')->assertJsonPath('data.can_set_first_number', true);
    $this->company->put('invoice-settings', ['first_number' => 57, 'invoice_prefix' => 'F'])->assertOk()->assertJsonPath('data.next_number', 'F-2026-0057');
    ($this->issue)(['sale_id' => ($this->sold)()['id']])->assertJsonPath('data.number', 'F-2026-0057');
    // Trop tard pour la changer : les numeros se suivent
    $this->company->put('invoice-settings', ['first_number' => 10])->assertOk()->assertJsonPath('data.next_number', 'F-2026-0058')->assertJsonPath('data.can_set_first_number', false);

    $this->travelTo('2027-01-04 10:00:00');
    $this->company->get('invoice-settings')->assertJsonPath('data.next_number', 'F-2027-0001');

    $this->company->put('invoice-settings', ['invoice_prefix' => 'AV'])->assertStatus(422)->assertJsonValidationErrors('credit_note_prefix');
    $this->company->put('invoice-settings', ['invoice_prefix' => '2026-'])->assertStatus(422);
});

test('le logo est redessine, prive, et reste sur les anciennes factures', function () {
    $upload = fn (UploadedFile $file, string $as = 'owner') => $this->company->post('invoice-settings/logo', ['logo' => $file], $as);
    $upload(UploadedFile::fake()->create('logo.png', 10, 'image/png'))->assertStatus(422);
    $upload(UploadedFile::fake()->create('logo.svg', 10, 'image/svg+xml'))->assertStatus(422);
    $upload(UploadedFile::fake()->image('logo.jpg', 1200, 400), 'manager')->assertForbidden();
    $upload(UploadedFile::fake()->image('logo.jpg', 1200, 400))->assertOk()->assertJsonPath('data.has_logo', true)->assertJsonMissingPath('data.logo_path');

    [$path] = Storage::disk('private')->allFiles("workspaces/{$this->company->workspace->id}/branding");
    expect(array_slice(getimagesizefromstring(Storage::disk('private')->get($path)), 0, 3))->toBe([600, 200, IMAGETYPE_PNG]);
    $this->company->get('invoice-settings/logo')->assertOk()->assertHeader('Content-Type', 'image/png');

    $id = ($this->issue)(['sale_id' => ($this->sold)()['id']])->json('data.id');
    $this->company->delete('invoice-settings/logo')->assertOk()->assertJsonPath('data.has_logo', false);
    $this->company->get('invoice-settings/logo')->assertNotFound();
    Storage::disk('private')->assertExists($path);
    expect($this->company->get("invoices/{$id}/pdf")->assertOk()->getContent())->toContain('/Image');
});

test('la facture part au client en PDF, avec l\'adresse de l\'entreprise pour repondre', function () {
    Notification::fake();
    $this->company->put('invoice-settings', ['email' => 'contact@baraka.test', 'legal_name' => 'Baraka'])->assertOk();
    $id = ($this->issue)(['sale_id' => ($this->sold)()['id'], 'language' => 'ar'])->json('data.id');
    $this->company->post("invoices/{$id}/send", ['email' => 'pas une adresse'])->assertStatus(422);
    $this->company->post("invoices/{$id}/send", ['email' => 'client@exemple.test'])->assertOk()->assertJsonPath('data.sent_to', 'client@exemple.test');

    Notification::assertSentOnDemand(InvoiceSent::class, function (InvoiceSent $sent, array $channels, object $to) {
        $mail = $sent->toMail($to);

        return $to->routes['mail'] === 'client@exemple.test' && $sent->locale === 'ar'
            && $mail->replyTo === [['contact@baraka.test', 'Baraka']]
            && $mail->rawAttachments[0]['name'] === 'FAC-2026-0001.pdf' && str_starts_with($mail->rawAttachments[0]['data'], '%PDF-');
    });

    $this->company->post("invoices/{$id}/cancel", ['reason' => 'Erreur'])->assertOk();
    $this->company->post("invoices/{$id}/send", ['email' => 'client@exemple.test'])->assertStatus(409);
});

test('chaque role ne fait que ce que ses droits permettent', function () {
    $sale = ($this->sold)();
    ($this->issue)(['sale_id' => $sale['id']], 'staff')->assertForbidden();
    $id = ($this->issue)(['sale_id' => $sale['id']], 'accountant')->assertCreated()->json('data.id');
    $this->company->get("invoices/{$id}/pdf", 'staff')->assertOk();
    $this->company->get('invoices', 'staff')->assertOk()->assertJsonCount(1, 'data');
    $this->company->post("invoices/{$id}/cancel", ['reason' => 'x'], 'staff')->assertForbidden();
    $this->company->post("invoices/{$id}/send", ['email' => 'a@exemple.test'], 'staff')->assertForbidden();
    $this->company->get('invoice-settings', 'staff')->assertForbidden();
    $this->company->get('invoice-settings', 'manager')->assertOk();
    $this->company->put('invoice-settings', ['footer' => 'x'], 'manager')->assertForbidden();
    $this->company->put('invoice-settings', ['footer' => 'x'], 'admin')->assertOk();
    $this->company->post("invoices/{$id}/cancel", ['reason' => 'x'], 'manager')->assertOk();
});

test('une autre entreprise ne voit, n\'annule et ne facture rien', function () {
    $sale = ($this->sold)();
    $id = ($this->issue)(['sale_id' => $sale['id']])->json('data.id');
    $other = Company::create();

    $other->get('invoices')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('totals.count', 0);
    $other->get("invoices/{$id}")->assertNotFound();
    $other->get("invoices/{$id}/pdf")->assertNotFound();
    $other->get("sales/{$sale['id']}/documents/delivery_note")->assertNotFound();
    $other->post("invoices/{$id}/cancel", ['reason' => 'x'])->assertNotFound();
    $other->post("invoices/{$id}/send", ['email' => 'a@exemple.test'])->assertNotFound();
    $other->post('invoices', ['sale_id' => $sale['id']])->assertNotFound();
    CurrentWorkspace::leave();
    expect(Invoice::withoutGlobalScopes()->findOrFail($id)->status)->toBe('issued');
});

test('les creances se classent par anciennete, depuis l\'echeance ou le jour de la vente', function () {
    stocked($this->company, $this->product, '50', '100', '2026-08-01');
    [$karim, $nadia] = [customer($this->company, 'Karim'), customer($this->company, 'Nadia')];
    $owed = fn (string $customer, string $date, ?string $due, string $quantity = '1') => ($this->sold)([
        'customer_id' => $customer, 'sale_date' => $date, 'due_date' => $due, 'items' => [['product_id' => $this->product, 'quantity' => $quantity]],
    ]);
    $owed($karim, '2026-12-20', '2026-12-27');       // echeance aujourd'hui : pas en retard
    $owed($karim, '2026-11-01', '2026-12-26', '2');  // 1 jour
    $owed($karim, '2026-11-27', null, '3');          // 30 jours
    $owed($karim, '2026-11-26', null, '4');          // 31 jours
    $owed($nadia, '2026-10-28', null, '5');          // 60 jours
    $owed($nadia, '2026-10-27', null, '6');          // 61 jours
    $owed($nadia, '2026-09-28', null, '7');          // 90 jours
    $owed($nadia, '2026-09-27', null, '8');          // 91 jours
    $this->company->post('sales/' . $owed($nadia, '2026-09-01', null)['id'] . '/payments', cash('150'))->assertCreated(); // payee

    $report = $this->company->get('customers/receivables', 'accountant')->assertOk()
        ->assertJsonPath('totals', ['total' => '5400.000000', 'not_due' => '150.000000', 'days_30' => '750.000000', 'days_60' => '1350.000000', 'days_90' => '1950.000000', 'older' => '1200.000000'])
        ->assertJsonPath('data.0.customer.name', 'Nadia')->assertJsonPath('data.0.total', '3900.000000')->assertJsonPath('data.0.oldest_on', '2026-09-27')->assertJsonPath('data.0.sales_count', 4)
        ->assertJsonPath('data.1.customer.name', 'Karim')->json();
    expect(sumOf($report['data'], 'total'))->toBe($report['totals']['total'])
        ->and($this->company->get('customers?owing=1')->json('totals.balance'))->toBe($report['totals']['total']);
    Company::create()->get('customers/receivables')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('totals.total', '0.000000');
});
