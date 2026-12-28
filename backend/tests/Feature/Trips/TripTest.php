<?php

use App\Models\AuditLog;
use App\Models\Document;
use App\Models\ExpenseCategory;
use App\Models\Plan;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
});

function trip(Company $company, array $data = [], string $as = 'owner'): string
{
    return $company->post('trips', [
        'name' => 'Istanbul decembre', 'destination_country' => 'TR', 'destination_city' => 'Istanbul',
        'currency_id' => currency('EUR'), ...$data,
    ], $as)->assertCreated()->json('data.id');
}

function expenseCategory(string $slug): string
{
    return ExpenseCategory::withoutGlobalScopes()->whereNull('workspace_id')->where('slug', $slug)->value('id');
}

test('un voyage se cree avec son budget par categorie, se modifie et se retrouve', function () {
    $id = trip($this->company, [
        'departure_date' => '2026-12-05', 'return_date' => '2026-12-12', 'budget_amount' => '900000',
        'budgets' => [
            ['expense_category_id' => expenseCategory('travel-accommodation'), 'budgeted_amount' => '150000.50'],
            ['expense_category_id' => expenseCategory('transport-shipping'), 'budgeted_amount' => '80000'],
        ],
    ]);

    $this->company->get("trips/{$id}")->assertOk()
        ->assertJsonPath('data.code', 'TRP-0001')
        ->assertJsonPath('data.status', 'planned')
        ->assertJsonPath('data.next_statuses', ['in_progress', 'cancelled'])
        ->assertJsonPath('data.departure_date', '2026-12-05')
        ->assertJsonPath('data.budget_amount', '900000.000000')
        ->assertJsonCount(2, 'data.budgets');

    // La liste recue remplace la precedente
    $this->company->put("trips/{$id}", ['budgets' => [
        ['expense_category_id' => expenseCategory('transport-shipping'), 'budgeted_amount' => '90000'],
    ]])->assertOk()->assertJsonCount(1, 'data.budgets')->assertJsonPath('data.budgets.0.budgeted_amount', '90000.000000')
        ->assertJsonPath('data.name', 'Istanbul decembre');

    trip($this->company, ['name' => 'Guangzhou', 'destination_country' => 'CN', 'destination_city' => 'Guangzhou']);
    $this->company->get('trips?search=guang')->assertJsonPath('data.*.name', ['Guangzhou']);
    $this->company->get('trips?country=TR')->assertJsonPath('data.*.code', ['TRP-0001']);
    // Sans date : encore en preparation, donc en tete
    $this->company->get('trips')->assertJsonPath('data.*.code', ['TRP-0002', 'TRP-0001']);
    $this->company->get('trips/options')->assertJsonCount(2, 'data');
});

test('les dates et le budget incoherents sont refuses', function () {
    $id = trip($this->company, ['departure_date' => '2026-12-05', 'budget_amount' => '1000']);
    $category = expenseCategory('insurance');

    $this->company->put("trips/{$id}", ['return_date' => '2026-12-04'])->assertJsonValidationErrorFor('return_date');
    $this->company->put("trips/{$id}", ['budgets' => [['expense_category_id' => $category, 'budgeted_amount' => '1000.01']]])->assertJsonValidationErrorFor('budget_amount');
    $this->company->put("trips/{$id}", ['budget_amount' => '5000', 'budgets' => [['expense_category_id' => $category, 'budgeted_amount' => '4000']]])->assertOk();
    // Baisser le total sous les categories deja saisies
    $this->company->put("trips/{$id}", ['budget_amount' => '3999'])->assertJsonValidationErrorFor('budget_amount');
    $this->company->put("trips/{$id}", ['budgets' => [
        ['expense_category_id' => $category, 'budgeted_amount' => '1'], ['expense_category_id' => $category, 'budgeted_amount' => '2'],
    ]])->assertJsonValidationErrorFor('budgets.0.expense_category_id');

    expect(fn () => DB::table('trips')->where('id', $id)->update(['return_date' => '2020-01-01']))->toThrow(QueryException::class, 'trips_dates_ordered');
});

test('le statut suit le deroulement du voyage', function () {
    $id = trip($this->company);
    $to = fn (string $status) => $this->company->put("trips/{$id}/status", ['status' => $status]);

    $to('completed')->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');
    $to('in_progress')->assertOk()->assertJsonPath('data.next_statuses', ['completed', 'cancelled']);
    $to('in_progress')->assertOk(); // deux clics de suite
    $to('completed')->assertOk();
    $to('cancelled')->assertStatus(409);
    $to('in_progress')->assertOk();
    $to('cancelled')->assertOk();
    $to('n_importe_quoi')->assertJsonValidationErrorFor('status');

    // Le statut ne se change pas en modifiant la fiche
    $this->company->put("trips/{$id}", ['status' => 'planned'])->assertOk()->assertJsonPath('data.status', 'cancelled');
});

test('un voyage sans operation se supprime, un voyage utilise est conserve', function () {
    $empty = trip($this->company, ['budget_amount' => '100', 'budgets' => [['expense_category_id' => expenseCategory('other'), 'budgeted_amount' => '5']]]);
    $this->company->delete("trips/{$empty}")->assertNoContent();
    $this->company->get("trips/{$empty}")->assertNotFound();

    subscribe($this->company, 'pro'); // le carnet de change n'est pas dans l'offre gratuite
    $used = trip($this->company);
    $this->company->post('currency-exchanges', [
        'trip_id' => $used, 'exchange_date' => '2026-12-01', 'paid_amount' => '25000',
        'received_currency_id' => currency('EUR'), 'received_amount' => '100',
    ])->assertCreated();
    $this->company->delete("trips/{$used}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
});

test('la limite de voyages de l\'offre est respectee', function () {
    $plan = Plan::where('slug', 'free')->sole();
    expect($plan->limits['max_trips'])->toBe(3);
    foreach ([1, 2, 3] as $n) {
        trip($this->company, ['name' => "Voyage {$n}"]);
    }

    $this->company->post('trips', ['name' => 'De trop', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])
        ->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
});

test('chaque role a les droits prevus sur les voyages', function (string $role, int $read, int $create, int $update, int $delete) {
    $id = trip($this->company);
    $new = ['name' => 'Dubai', 'destination_country' => 'AE', 'currency_id' => currency('AED')];

    expect($this->company->get('trips', $role)->status())->toBe($read)
        ->and($this->company->get("trips/{$id}", $role)->status())->toBe($read)
        ->and($this->company->get("trips/{$id}/documents", $role)->status())->toBe($read)
        ->and($this->company->post('trips', $new, $role)->status())->toBe($create)
        ->and($this->company->put("trips/{$id}", ['name' => 'X'], $role)->status())->toBe($update)
        ->and($this->company->put("trips/{$id}/status", ['status' => 'in_progress'], $role)->status())->toBe($update)
        ->and($this->company->delete("trips/{$id}", $role)->status())->toBe($delete);
})->with([
    ['owner', 200, 201, 200, 204],
    ['admin', 200, 201, 200, 204],
    ['manager', 200, 201, 200, 403],
    ['staff', 200, 403, 403, 403],
    ['accountant', 200, 403, 403, 403],
]);

test('une autre entreprise ne voit ni ne touche un voyage, ses pieces jointes et son budget', function () {
    Storage::fake('private');
    $id = trip($this->company);
    $document = $this->company->post("trips/{$id}/documents", ['type' => 'other', 'file' => UploadedFile::fake()->image('visa.jpg')])->assertCreated()->json('data.id');
    $other = Company::create();
    $mine = trip($other);

    $other->get('trips')->assertJsonPath('data.*.id', [$mine]);
    $other->get('trips/options')->assertJsonPath('data.*.id', [$mine]);
    $other->get("trips/{$id}")->assertNotFound();
    $other->put("trips/{$id}", ['name' => 'Pirate'])->assertNotFound();
    $other->put("trips/{$id}/status", ['status' => 'cancelled'])->assertNotFound();
    $other->delete("trips/{$id}")->assertNotFound();
    $other->get("trips/{$id}/documents")->assertNotFound();
    $other->get("trips/{$id}/documents/{$document}/file")->assertNotFound();
    $other->delete("trips/{$id}/documents/{$document}")->assertNotFound();
    // Piece jointe d'autrui demandee a travers son propre voyage
    $other->get("trips/{$mine}/documents/{$document}/file")->assertNotFound();
    $other->post("trips/{$id}/documents", ['type' => 'other', 'file' => UploadedFile::fake()->image('x.jpg')])->assertNotFound();

    expect(fn () => DB::table('exchange_rates')->insert([
        'id' => fake()->uuid(), 'workspace_id' => $other->workspace->id, 'trip_id' => $id, 'from_currency_id' => currency('EUR'),
        'to_currency_id' => currency('DZD'), 'rate_type' => 'custom', 'rate' => '1', 'rate_date' => '2026-12-01',
    ]))->toThrow(QueryException::class, 'exchange_rates_trip_id_workspace_id_foreign');
});

test('une piece jointe se range hors du dossier public et se relit telle quelle', function () {
    Storage::fake('private');
    $id = trip($this->company);
    $file = UploadedFile::fake()->image('Billet Alger → Istanbul.png', 320, 200);

    $document = $this->company->post("trips/{$id}/documents", ['type' => 'receipt', 'file' => $file, 'notes' => 'Aller-retour'])
        ->assertCreated()->assertJsonPath('data.file_name', 'Billet Alger → Istanbul.png')->assertJsonMissingPath('data.file_path')->json('data');
    $stored = Document::withoutGlobalScopes()->findOrFail($document['id']);

    expect($stored->file_path)->toStartWith("workspaces/{$this->company->workspace->id}/documents/")
        ->and($stored->width)->toBe(320);
    Storage::disk('private')->assertExists($stored->file_path);

    $response = $this->company->get("trips/{$id}/documents/{$document['id']}/file", 'accountant')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    expect($response->streamedContent())->toBe($file->getContent());

    $this->company->delete("trips/{$id}/documents/{$document['id']}", 'staff')->assertForbidden();
    $this->company->delete("trips/{$id}/documents/{$document['id']}")->assertNoContent();
    Storage::disk('private')->assertMissing($stored->file_path);
});

test('un fichier deguise, trop lourd ou au-dela du stockage de l\'offre est refuse', function () {
    Storage::fake('private');
    $id = trip($this->company);
    $send = fn ($file) => $this->company->post("trips/{$id}/documents", ['type' => 'other', 'file' => $file]);

    // De vrais fichiers : ceux de fake() annoncent le type de leur extension, sans examiner le contenu
    foreach (['recu.jpg' => '<?php echo 1;', 'facture.pdf' => '<html><script>alert(1)</script></html>'] as $name => $content) {
        file_put_contents($path = tempnam(sys_get_temp_dir(), 'test'), $content);
        $send(new UploadedFile($path, $name, 'image/jpeg', null, true))->assertJsonValidationErrorFor('file');
    }
    $send(UploadedFile::fake()->create('gros.pdf', 10241, 'application/pdf'))->assertJsonValidationErrorFor('file');

    $limit = Plan::where('slug', 'free')->sole()->limits['max_storage_mb'] * 1024 * 1024;
    DB::table('documents')->insert([
        'id' => fake()->uuid(), 'workspace_id' => $this->company->workspace->id, 'uploaded_by' => $this->company->members['owner']->id,
        'type' => 'other', 'file_path' => 'x', 'file_name' => 'x', 'mime_type' => 'image/png', 'file_size' => $limit,
    ]);
    $send(UploadedFile::fake()->image('dernier.png'))->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
    expect(Storage::disk('private')->allFiles())->toBe([]);
});

test('creation, statut et budget laissent une trace', function () {
    $id = trip($this->company, ['budget_amount' => '10', 'budgets' => [['expense_category_id' => expenseCategory('other'), 'budgeted_amount' => '5']]]);
    $this->company->put("trips/{$id}/status", ['status' => 'in_progress'], 'manager')->assertOk();

    $logs = AuditLog::withoutGlobalScopes()->where('workspace_id', $this->company->workspace->id)->whereNotNull('user_id')->orderBy('created_at')->get();
    expect($logs->pluck('event')->all())->toBe(['created', 'created', 'updated'])
        ->and($logs->last()->user_id)->toBe($this->company->members['manager']->id);
});
