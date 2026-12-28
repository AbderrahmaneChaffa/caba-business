<?php

use App\Models\AiUsageLog;
use App\Models\SystemSetting;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Sleep;

require_once __DIR__ . '/../Sales/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

const AI_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

/** Reponse du service d'IA. Aucun test n'appelle le vrai service. */
function answer(array $data, int $input = 900, int $output = 100): array
{
    return ['choices' => [['message' => ['content' => json_encode($data)]]], 'usage' => ['prompt_tokens' => $input, 'completion_tokens' => $output]];
}

beforeEach(function () {
    Http::preventStrayRequests();
    Sleep::fake();
    config(['ai.provider' => 'nvidia', 'ai.retries' => 3, 'ai.providers.nvidia.key' => 'nvapi-secret-de-test', 'ai.providers.nvidia.url' => 'https://integrate.api.nvidia.com/v1']);
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    subscribe($this->company, 'pro');
    $this->say = function (array $data, string $as = 'owner', string $text = 'une phrase') {
        Http::swap(new Illuminate\Http\Client\Factory());
        Http::fake([AI_URL => Http::response(answer($data))]);

        return $this->company->post('assistant/text', ['text' => $text], $as);
    };
    $this->photo = fn (array $data = [], string $as = 'owner') => $this->company->post('assistant/document', [
        'kind' => 'purchase', 'pages' => [UploadedFile::fake()->image('facture.jpg', 800, 1000)], ...$data,
    ], $as);
});

test('une phrase devient un achat prerempli, sans rien enregistrer', function () {
    $supplier = supplier($this->company, 'Saatçi Toptan');
    $product = boxedProduct($this->company, ['name' => 'Montre classique', 'variants' => [['name' => 'Noir'], ['name' => 'Dorée']]]);
    boxedProduct($this->company, ['name' => 'Coque de téléphone']);
    $trip = $this->company->post('trips', ['name' => 'Istanbul, montres', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->assertCreated()->json('data.id');

    $draft = ($this->say)([
        'kind' => 'purchase', 'date' => '2026-12-20', 'party' => 'saatci', 'trip' => 'Istanbul', 'currency' => 'EUR', 'exchange_rate' => '250',
        'items' => [['name' => 'montres classiques dorées', 'quantity' => '10', 'unit' => 'ctn', 'pieces_per_unit' => '48', 'price' => '2.50', 'price_for' => 'piece']],
        'shipping' => '12.00', 'maybe_centimes' => false,
    ], text: 'J\'ai acheté dix cartons de montres classiques dorées')->assertOk()->json('data');

    expect($draft)->kind->toBe('purchase')->allowed->toBeTrue()
        // Le carton de la fiche en contient 40, pas 48 : la difference est dite, pas corrigee
        ->notices->toBe([['code' => 'packaging_differs', 'name' => 'Montre classique', 'unit' => 'ctn', 'said' => '48', 'known' => '40']])
        ->and($draft['draft']['supplier']['match']['id'])->toBe($supplier)->and($draft['draft']['trip']['match']['id'])->toBe($trip)
        ->and($draft['draft'])->order_date->toBe('2026-12-20')->currency_id->toBe(currency('EUR'))->exchange_rate->toBe('250')->shipping_cost->toBe('12')->tax_amount->toBeNull()
        ->and($draft['draft']['items'][0])->unit_id->toBe(unit('ctn'))->pieces_per_unit->toBe('48')
        ->quantity->toBe('10')->unit_price->toBe('2.5')->price_basis->toBe('base')
        ->and($draft['draft']['items'][0]['product']['id'])->toBe($product)
        ->and($draft['draft']['items'][0]['variant_id'])->toBe(DB::table('product_variants')->where('name', 'Dorée')->value('id'))
        ->and(DB::table('purchases')->count())->toBe(0);

    // Le formulaire recu s'enregistre tel quel par la route habituelle, qui recalcule tout
    $line = $draft['draft']['items'][0];
    $this->company->post('purchases', [
        'supplier_id' => $supplier, 'order_date' => '2026-12-20', 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'status' => 'ordered',
        'items' => [['product_id' => $product, ...array_intersect_key($line, array_flip(['variant_id', 'unit_id', 'quantity', 'unit_price', 'price_basis']))]],
    ])->assertCreated()->assertJsonPath('data.total_amount', '1000.000000');
});

test('seule la phrase part chez le fournisseur d\'IA, jamais les fiches de l\'espace', function () {
    supplier($this->company, 'Saatçi Toptan');
    customer($this->company, 'Karim Benali');
    boxedProduct($this->company, ['name' => 'Montre classique']);
    $this->company->post('expense-categories', ['name' => 'Gardiennage du dépôt', 'allocation_type' => 'direct'])->assertCreated();
    $other = Company::create();
    $other->post('expense-categories', ['name' => 'Categorie du voisin', 'allocation_type' => 'direct'])->assertCreated();

    ($this->say)(['kind' => 'other'], text: 'Bonjour, il fait beau')->assertOk()->assertExactJson(['data' => ['kind' => 'other']]);

    Http::assertSentCount(1);
    Http::assertSent(function (Request $request) {
        $body = json_encode($request->data(), JSON_UNESCAPED_UNICODE);
        expect($request->hasHeader('Authorization', 'Bearer nvapi-secret-de-test'))->toBeTrue()
            ->and($body)->toContain('Bonjour, il fait beau', 'Gardiennage du dépôt', 'chat_template_kwargs')
            ->not->toContain('Saat', 'Karim', 'Montre', 'voisin', $this->company->members['owner']->email, $this->company->workspace->name);

        return $request['model'] === 'nvidia/nemotron-3-ultra-550b-a55b' && $request['response_format']['type'] === 'json_schema';
    });
    // Le journal compte, il ne recopie pas
    $log = DB::table('ai_usage_logs')->sole();
    expect($log)->workspace_id->toBe($this->company->workspace->id)->total_tokens->toBe(1000)->status->toBe('success')
        ->and(json_encode($log))->not->toContain('Bonjour', 'secret');
});

test('rien de ce que dit le modele n\'est cru sur parole', function () {
    $product = boxedProduct($this->company);
    $data = ($this->say)([
        'kind' => 'purchase', 'date' => '2027-06-01', 'party' => ['un' => 'tableau'], 'currency' => 'BTC', 'exchange_rate' => '-3', 'later_date' => '2027-02-30',
        'invoice_number' => str_repeat('9', 300), 'discount' => '1e9', 'shipping' => 'douze', 'tax' => 4.5, 'maybe_centimes' => true,
        'items' => [
            ['name' => 'Montre', 'quantity' => '10; drop table', 'unit' => 'palette', 'price' => '٢٫٥', 'price_for' => 'lune', 'product_id' => 'x'],
            ['name' => 'Montre', 'quantity' => '3', 'unit' => 'kg', 'price' => '5'],
            'pas une ligne',
        ],
    ])->assertOk()->json('data');

    expect($data['draft'])->order_date->toBeNull()->expected_date->toBeNull()->currency_id->toBeNull()->exchange_rate->toBeNull()
        ->discount_amount->toBeNull()->shipping_cost->toBeNull()->tax_amount->toBe('4.5')->items->toHaveCount(2)
        ->and(strlen($data['draft']['supplier_invoice_number']))->toBe(100)
        ->and($data['draft']['supplier'])->toBe(['heard' => null, 'match' => null, 'candidates' => []])
        ->and($data['draft']['items'][0])->quantity->toBeNull()->unit_price->toBe('2.5')->price_basis->toBe('unit')->unit_id->toBe(unit('ctn'))
        ->and($data['draft']['items'][0]['product']['id'])->toBe($product)
        // Un kilo de montres ne se convertit pas en pieces
        ->and($data['draft']['items'][1]['unit_id'])->toBeNull()
        ->and(array_column($data['notices'], 'code'))->toBe(['unit_unusable', 'future_date', 'centimes']);
});

test('un nom ambigu ou inconnu est laisse au choix de la personne', function () {
    $noir = boxedProduct($this->company, ['name' => 'Montre noire', 'name_ar' => 'ساعة سوداء']);
    $rose = boxedProduct($this->company, ['name' => 'Montre rose', 'name_ar' => 'ساعة وردية']);
    supplier($this->company, 'Yiwu Trading');
    $items = fn (string ...$names) => ($this->say)(['kind' => 'purchase', 'party' => 'Fournisseur jamais vu', 'items' => array_map(fn (string $name) => ['name' => $name, 'quantity' => '1'], $names)])->assertOk()->json('data.draft');

    $draft = $items('montres', 'montre rose', 'الساعات الوردية', 'MONTRE NOIR', 'parapluie');
    expect($draft['supplier'])->toBe(['heard' => 'Fournisseur jamais vu', 'match' => null, 'candidates' => []])
        ->and($draft['items'][0]['product'])->toBeNull()
        ->and(collect($draft['items'][0]['candidates'])->pluck('id')->sort()->values()->all())->toBe(collect([$noir, $rose])->sort()->values()->all())
        ->and($draft['items'][1]['product']['id'])->toBe($rose)
        ->and($draft['items'][2]['product']['id'])->toBe($rose)
        ->and($draft['items'][3]['product']['id'])->toBe($noir)
        ->and($draft['items'][4])->product->toBeNull()->candidates->toBe([])->heard->toBe('parapluie');
});

test('depense et vente se preremplissent aussi', function () {
    $draft = ($this->say)(['kind' => 'expense', 'party' => 'Hotel Pera', 'category' => 'travel-accommodation', 'total' => '120', 'currency' => 'EUR', 'date' => '2026-12-19'])->assertOk()->json('data.draft');
    expect($draft)->expense_category_id->toBe(category('travel-accommodation'))->amount->toBe('120')->currency_id->toBe(currency('EUR'))->vendor->toBe('Hotel Pera')->expense_date->toBe('2026-12-19');

    $karim = customer($this->company, 'Karim Benali');
    boxedProduct($this->company);
    $data = ($this->say)([
        'kind' => 'sale', 'party' => 'كريم', 'currency' => 'EUR', 'paid' => 'part', 'paid_amount' => '5000', 'later_date' => '2027-01-15',
        'items' => [['name' => 'montre', 'quantity' => '10', 'unit' => 'pcs', 'price' => '550', 'price_for' => 'piece']],
    ])->assertOk()->json('data');
    expect($data['draft'])->received->toBe('part')->received_amount->toBe('5000')->due_date->toBe('2027-01-15')
        ->and($data['draft']['customer'])->toBe(['heard' => 'كريم', 'match' => null, 'candidates' => []])
        ->and($data['draft']['items'][0])->price_basis->toBe('unit')->unit_id->toBe(unit('pcs'))
        ->and(array_column($data['notices'], 'code'))->toBe(['sale_currency']);

    expect(($this->say)(['kind' => 'sale', 'party' => 'karim', 'items' => []])->json('data.draft.customer.match.id'))->toBe($karim);
});

test('une question renvoie a la bonne fiche, sans que le modele donne un chiffre', function () {
    $karim = customer($this->company, 'Karim Benali');
    expect(($this->say)(['kind' => 'question', 'topic' => 'customer_balance', 'subject' => 'Karim'])->assertOk()->json('data'))
        ->toBe(['kind' => 'question', 'topic' => 'customer_balance', 'allowed' => true, 'subject' => ['heard' => 'Karim', 'match' => ['id' => $karim, 'name' => 'Karim Benali'], 'candidates' => []]])
        ->and(($this->say)(['kind' => 'question', 'topic' => 'profit', 'from' => '2026-11-01', 'to' => '2026-11-30'])->json('data'))
        ->from->toBe('2026-11-01')->to->toBe('2026-11-30')
        ->and(($this->say)(['kind' => 'question', 'topic' => 'virement'])->json('data'))->toBe(['kind' => 'other']);
});

test('chaque role ne recoit que ce qu\'il peut enregistrer ou consulter', function () {
    supplier($this->company, 'Saatçi Toptan');
    $purchase = ['kind' => 'purchase', 'party' => 'Saatçi', 'items' => []];

    foreach (['owner', 'admin', 'manager', 'staff'] as $role) {
        ($this->say)($purchase, $role)->assertOk()->assertJsonPath('data.allowed', true)->assertJsonPath('data.draft.supplier.match.name', 'Saatçi Toptan');
    }
    // Le comptable n'a pas l'assistant ; le vendeur ne voit pas les benefices
    ($this->say)($purchase, 'accountant')->assertForbidden();
    ($this->photo)(as: 'accountant')->assertForbidden();
    $this->company->get('assistant', 'accountant')->assertForbidden();
    Http::assertNothingSent();
    expect(($this->say)(['kind' => 'question', 'topic' => 'profit'], 'staff')->assertOk()->json('data'))->toBe(['kind' => 'question', 'topic' => 'profit', 'allowed' => false]);

    // Sans le droit d'acheter, aucune fiche n'est consultee
    DB::table('role_has_permissions')->where('role_id', DB::table('roles')->where('name', 'staff')->whereNull('workspace_id')->value('id'))
        ->where('permission_id', DB::table('permissions')->where('name', 'create_purchases')->value('id'))->delete();
    app(Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    expect(($this->say)($purchase, 'staff')->assertOk()->json('data'))->toBe(['kind' => 'purchase', 'allowed' => false]);
    ($this->photo)(as: 'staff')->assertForbidden();
});

test('un espace ne retrouve jamais les fiches d\'un autre', function () {
    supplier($this->company, 'Saatçi Toptan');
    boxedProduct($this->company);
    customer($this->company, 'Karim');
    $other = $this->company;
    $this->company = Company::create();
    subscribe($this->company, 'pro');

    $data = ($this->say)(['kind' => 'purchase', 'party' => 'Saatçi Toptan', 'invoice_number' => 'F-1', 'items' => [['name' => 'Montre', 'quantity' => '1']]])->assertOk()->json('data');
    expect($data['draft']['supplier'])->toBe(['heard' => 'Saatçi Toptan', 'match' => null, 'candidates' => []])
        ->and($data['draft']['items'][0])->product->toBeNull()->candidates->toBe([])
        ->and(($this->say)(['kind' => 'question', 'topic' => 'customer_balance', 'subject' => 'Karim'])->json('data.subject.match'))->toBeNull()
        ->and($this->company->get('assistant')->json('data.used'))->toBe(2000)
        ->and($other->get('assistant')->json('data.used'))->toBe(0);
    $this->company = $other;
    $outsider = Company::create()->members['owner'];
    $other->members['intrus'] = $outsider;
    ($this->say)(['kind' => 'other'], 'intrus')->assertForbidden();
});

test('l\'offre, le quota du mois et l\'administration limitent l\'assistant', function () {
    $refused = function (string $code, int $status) {
        ($this->say)(['kind' => 'other'])->assertStatus($status)->assertJsonPath('error.code', $code);
        Http::assertNothingSent();
    };
    subscribe($this->company, 'free');
    $refused('FEATURE_NOT_IN_PLAN', 403);
    subscribe($this->company, 'starter');
    expect($this->company->get('assistant')->json('data'))->toBe(['state' => 'available', 'provider' => 'NVIDIA', 'features' => ['text' => true, 'voice' => false, 'document' => false], 'used' => 0, 'maximum' => 50000]);
    ($this->say)(['kind' => 'other'])->assertOk();
    ($this->photo)()->assertForbidden()->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');

    DB::table('ai_usage_logs')->update(['total_tokens' => 50000]);
    $refused('AI_QUOTA_EXCEEDED', 403);
    // Le quota repart au debut du mois
    DB::table('ai_usage_logs')->update(['created_at' => now()->startOfMonth()->subDay()]);
    ($this->say)(['kind' => 'other'])->assertOk();

    SystemSetting::store(['ai_enabled' => false]);
    expect($this->company->get('assistant')->json('data.state'))->toBe('disabled');
    $refused('AI_UNAVAILABLE', 503);
});

test('sans cle valable, les fonctions d\'IA sont annoncees pour plus tard et aucun appel ne part', function () {
    $keys = [null, '', '  ', 'your_nvidia_api_key', 'your_api_key_here', 'nvapi-xxxxxxxxxxxxxxxx', 'changeme', 'fake-key', 'test', '<cle>', 'nvapi-...'];
    // Coupees ou non par l'administration, elles ne sont pas en panne : elles ne sont pas encore la
    foreach ([true, false] as $enabled) {
        SystemSetting::store(['ai_enabled' => $enabled]);

        foreach ($keys as $key) {
            // Plus d'appels qu'une personne n'en fait en une minute
            Illuminate\Support\Facades\Cache::flush();
            config(['ai.providers.nvidia.key' => $key]);
            // Laravel garde le controleur d'une requete a l'autre du meme test, avec la cle precedente
            collect(Route::getRoutes())->each->flushController();
            expect($this->company->get('assistant')->json('data.state'))->toBe('coming_soon')
                ->and(array_unique(array_values($this->getJson('/api/v1/platform')->json('data.features'))))->toBe(['coming_soon']);
            ($this->say)(['kind' => 'other'])->assertForbidden()->assertJsonPath('error.code', 'FEATURE_COMING_SOON');
            Http::assertNothingSent();
            ($this->photo)()->assertForbidden()->assertJsonPath('error.code', 'FEATURE_COMING_SOON');
            Http::assertNothingSent();
        }
    }
    expect(DB::table('ai_usage_logs')->count())->toBe(0);
    $this->artisan('ai:check')->assertFailed();
    Http::assertNothingSent();
});

test('l\'etat des fonctions suit la cle, le reglage et ce qui est vraiment developpe', function () {
    $states = fn () => $this->getJson('/api/v1/platform')->assertOk()->json('data.features');
    // La vente en ligne n'est pas une fonction d'IA : elle attend l'ouverture de Caba Market
    $soon = ['document_recognition' => 'coming_soon', 'price_suggestions' => 'coming_soon', 'online_store' => 'coming_soon'];

    expect($states())->toBe(['voice_entry' => 'available', 'invoice_reading' => 'available', 'business_assistant' => 'available', ...$soon]);
    SystemSetting::store(['ai_enabled' => false]);
    expect($states())->toBe(['voice_entry' => 'disabled', 'invoice_reading' => 'disabled', 'business_assistant' => 'disabled', ...$soon]);

    // Un autre fournisseur se branche par la configuration seule
    SystemSetting::store(['ai_enabled' => true]);
    config(['ai.provider' => 'openai', 'ai.providers.nvidia.key' => null, 'ai.providers.openai.key' => 'sk-proj-2f8a41', 'ai.providers.openai.model' => 'modele-choisi']);
    expect($states()['voice_entry'])->toBe('available');
    collect(Route::getRoutes())->each->flushController();
    Http::swap(new Illuminate\Http\Client\Factory());
    Http::fake(['https://api.openai.com/v1/chat/completions' => Http::response(answer(['kind' => 'other']))]);
    $this->company->post('assistant/text', ['text' => 'une phrase'])->assertOk();
    Http::assertSent(fn (Request $request) => $request['model'] === 'modele-choisi' && $request->hasHeader('Authorization', 'Bearer sk-proj-2f8a41'));
});

test('une panne du service est retentee, puis annoncee sans bloquer le reste', function () {
    $sequence = function (...$replies) {
        Http::swap(new Illuminate\Http\Client\Factory());
        Http::fake([AI_URL => array_reduce($replies, fn ($sequence, $reply) => $sequence->pushResponse($reply), Http::sequence())]);

        return $this->company->post('assistant/text', ['text' => 'une phrase']);
    };
    // Surcharge passagere, puis reponse entouree de texte
    $sequence(Http::response('', 503), Http::response('', 429), Http::response(['choices' => [['message' => ['content' => "<think>{hum}</think>```json\n{\"kind\":\"other\"}\n```"]]]]))
        ->assertOk()->assertJsonPath('data.kind', 'other');
    Http::assertSentCount(3);

    // Un modele qui ne sait pas imposer un schema est redemande sans lui
    $sequence(Http::response(['detail' => 'response_format'], 400), Http::response(answer(['kind' => 'other'])))->assertOk();
    expect(Http::recorded()[1][0]->data())->not->toHaveKey('response_format');

    // Une cle refusee ne se retente pas, et son detail reste dans le journal
    $sequence(Http::response(['detail' => 'nvapi-secret-de-test'], 401))->assertStatus(503)->assertJsonPath('error.code', 'AI_UNAVAILABLE')->assertDontSee('nvapi')->assertDontSee('401');
    Http::assertSentCount(1);
    expect(AiUsageLog::withoutGlobalScopes()->where('status', 'error')->sole())->error_message->toBe('HTTP 401')->total_tokens->toBe(0);

    // Une reponse illisible a quand meme consomme des jetons
    $sequence(...array_fill(0, 4, Http::response(['choices' => [['message' => ['content' => 'Desole']]], 'usage' => ['prompt_tokens' => 10, 'completion_tokens' => 1]])))->assertStatus(503);
    expect(AiUsageLog::withoutGlobalScopes()->where('error_message', 'unreadable answer')->sole()->total_tokens)->toBe(44);

    Http::swap(new Illuminate\Http\Client\Factory());
    Http::fake(fn () => throw new Illuminate\Http\Client\ConnectionException('cURL error 28'));
    $this->company->post('assistant/text', ['text' => 'une phrase'])->assertStatus(503);
    expect(AiUsageLog::withoutGlobalScopes()->where('status', 'timeout')->exists())->toBeTrue();
    purchase($this->company)->assertCreated();
});

test('la photo d\'une facture est lue, comparee a son total et a ce qui existe deja', function () {
    $supplier = supplier($this->company, 'Saatçi Toptan');
    $existing = purchase($this->company, ['supplier_id' => $supplier, 'supplier_invoice_number' => 'INV-77'])->assertCreated()->json('data');
    Http::fake([AI_URL => Http::response(answer([
        // Le type choisi par la personne l'emporte sur celui que lirait le modele
        'kind' => 'expense', 'party' => 'SAATCI TOPTAN', 'currency' => 'EUR', 'invoice_number' => 'inv-77', 'total' => '130', 'shipping' => '5',
        'items' => [['name' => 'Montre', 'quantity' => '10', 'unit' => 'ctn', 'price' => '12', 'price_for' => 'unit']],
    ]))]);

    $data = ($this->photo)()->assertOk()->json('data');
    expect($data)->kind->toBe('purchase')->notices->toBe([
        ['code' => 'total_differs', 'said' => '130', 'known' => '125'],
        ['code' => 'duplicate', 'label' => $existing['code'], 'page' => 'purchases', 'id' => $existing['id']],
    ]);
    Http::assertSent(fn (Request $request) => $request['model'] === 'nvidia/nemotron-3.5-super-vl-120b-a12b'
        && str_starts_with($request['messages'][1]['content'][1]['image_url']['url'], 'data:image/jpeg;base64,'));
    expect(DB::table('ai_usage_logs')->sole())->operation->toBe('ocr_invoice')->request_metadata->toContain('"pages":1')
        ->and(DB::table('documents')->count())->toBe(0);
});

test('un fichier deja joint a un achat est reconnu, un fichier interdit est refuse', function () {
    $purchase = purchase($this->company)->assertCreated()->json('data');
    $file = UploadedFile::fake()->image('facture.jpg', 300, 300);
    $checksum = hash_file('sha256', $file->path());
    $this->company->post("purchases/{$purchase['id']}/documents", ['file' => $file, 'type' => 'invoice'])->assertCreated()->assertJsonMissingPath('data.checksum');
    Http::fake([AI_URL => Http::response(answer(['kind' => 'purchase', 'items' => []]))]);

    expect(($this->photo)(['checksum' => $checksum])->assertOk()->json('data.notices'))->toBe([['code' => 'duplicate_file', 'page' => 'purchases', 'id' => $purchase['id'], 'label' => $purchase['code']]])
        ->and(($this->photo)(['checksum' => $checksum, 'kind' => 'expense'])->json('data.notices'))->toBe([]);

    ($this->photo)(['pages' => [UploadedFile::fake()->create('facture.pdf', 10, 'application/pdf')]])->assertUnprocessable();
    ($this->photo)(['pages' => []])->assertUnprocessable();
    ($this->photo)(['kind' => 'sale'])->assertUnprocessable();
    $this->company->post('assistant/text', ['text' => str_repeat('a', 2001)])->assertUnprocessable();
});

test('le proprietaire et la plateforme suivent la consommation, sans voir ni texte ni cle', function () {
    ($this->say)(['kind' => 'other'], 'staff')->assertOk();
    ($this->say)(['kind' => 'other'])->assertOk();
    $usage = $this->company->get('assistant/usage')->assertOk()->json('data');
    expect($usage)->used->toBe(2000)->maximum->toBe(200000)->people->toHaveCount(2)
        ->and($usage['people'][0])->count->toBe(1)->failed->toBe(0)->tokens->toBe(1000);

    [, $token] = superAdmin();
    bearer($token, 'GET', 'admin/system')->assertOk()->assertJsonPath('data.assistant.configured', true)->assertJsonPath('data.assistant.month', 2000)->assertDontSee('nvapi');
    bearer($token, 'PUT', 'admin/settings', ['registrations_open' => true, 'support_email' => null, 'support_phone' => null, 'ai_enabled' => false])->assertOk()->assertJsonPath('data.ai_enabled', false);
    expect(DB::table('platform_logs')->where('event', 'settings_updated')->sole()->details)->toContain('ai_enabled');
    ($this->say)(['kind' => 'other'])->assertStatus(503);
});

test('la commande de verification dit si la cle fonctionne, sans jamais la montrer', function () {
    Http::fake([AI_URL => Http::sequence()
        ->push(answer(['kind' => 'expense', 'total' => '45', 'currency' => 'EUR']))
        ->push(answer(['kind' => 'sale', 'currency' => 'DZD']))
        ->push(answer(['kind' => 'expense', 'total' => '150.00', 'currency' => 'EUR']))]);
    $this->artisan('ai:check')->expectsOutputToContain('pret')->doesntExpectOutputToContain('nvapi')->assertSuccessful();
    Http::assertSent(fn (Request $request) => str_starts_with(data_get($request->data(), 'messages.1.content.1.image_url.url', ''), 'data:image/png;base64,'));

    Http::swap(new Illuminate\Http\Client\Factory());
    Http::fake([AI_URL => Http::response(['detail' => 'nvapi-secret-de-test refused'], 401)]);
    $this->artisan('ai:check')->expectsOutputToContain('HTTP 401')->doesntExpectOutputToContain('nvapi')->assertFailed();

    config(['ai.providers.nvidia.key' => 'your-nvidia-api-key']);
    app()->forgetInstance(App\AI\LanguageModel::class);
    $this->artisan('ai:check')->expectsOutputToContain('Aucune cle')->assertFailed();
});
