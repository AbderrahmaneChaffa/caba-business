<?php

use App\Models\Currency;
use App\Models\Plan;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\Unit;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;

/**
 * Entreprise de test : un espace, et un membre par role demande.
 */
final class Company
{
    /** @var array<string, User> */
    public array $members = [];

    public function __construct(public readonly Workspace $workspace)
    {
    }

    public static function create(string ...$roles): self
    {
        app()->forgetInstance('current_workspace_id');

        $owner = User::factory()->create(['email_verified_at' => now()]);
        $company = new self(Workspace::factory()->create(['owner_id' => $owner->id]));
        $company->join('owner', $owner);

        foreach ($roles as $role) {
            $company->join($role, User::factory()->create(['email_verified_at' => now()]));
        }

        return $company;
    }

    public function join(string $role, User $user): void
    {
        WorkspaceMember::factory()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => $user->id,
            'role_id' => Role::where('name', $role)->whereNull('workspace_id')->firstOrFail()->id,
        ]);
        $this->members[$role] = $user;
    }

    /** Appel de l'API par un membre de cette entreprise, comme dans une requete neuve. */
    public function call(string $method, string $path, array $data = [], string $as = 'owner')
    {
        app()->forgetInstance('current_workspace_id');
        app()->forgetInstance('current_workspace');
        app('auth')->forgetGuards();

        return test()->actingAs($this->members[$as]->fresh())
            ->json($method, "/api/v1/workspaces/{$this->workspace->id}/{$path}", $data);
    }

    public function get(string $path, string $as = 'owner')
    {
        return $this->call('GET', $path, [], $as);
    }

    public function post(string $path, array $data, string $as = 'owner')
    {
        return $this->call('POST', $path, $data, $as);
    }

    public function put(string $path, array $data, string $as = 'owner')
    {
        return $this->call('PUT', $path, $data, $as);
    }

    public function delete(string $path, string $as = 'owner')
    {
        return $this->call('DELETE', $path, [], $as);
    }
}

/**
 * Suspend les controles de la base (journaux inalterables, cles etrangeres), jusqu'a la fin de la transaction
 * ou de la connexion. Seul le proprietaire des tables le peut : « do » est donc execute sous son nom.
 */
function withoutTriggers(bool $forTransaction = true): void
{
    DB::statement('do $$ begin set ' . ($forTransaction ? 'local ' : '') . 'session_replication_role = replica; end $$');
}

/** Abonnement actif a une offre, a la place du precedent. */
function subscribe(Company $company, string $plan): void
{
    Subscription::where('workspace_id', $company->workspace->id)->delete();
    Subscription::factory()->create(['workspace_id' => $company->workspace->id, 'plan_id' => Plan::where('slug', $plan)->sole()->id]);
}

function currency(string $code): string
{
    return Currency::withoutGlobalScopes()->whereNull('workspace_id')->where('code', $code)->value('id');
}

function unit(string $symbol): string
{
    return Unit::withoutGlobalScopes()->whereNull('workspace_id')->where('symbol', $symbol)->value('id');
}

/** Produit vendu a la piece, achete par cartons de 40. */
function boxedProduct(Company $company, array $extra = []): string
{
    return $company->post('products', [
        'name' => 'Montre',
        'base_unit_id' => unit('pcs'),
        'purchase_unit_id' => unit('ctn'),
        'packagings' => [['unit_id' => unit('ctn'), 'quantity' => '40']],
        ...$extra,
    ])->assertCreated()->json('data.id');
}

/** Fournisseur cree par l'API. */
function supplier(Company $company, string $name = 'Fournisseur'): string
{
    return $company->post('suppliers', ['name' => $name])->assertCreated()->json('data.id');
}

/**
 * Achat de reference : 10 cartons de 40 pieces a 10 EUR le carton, taux 250, soit 100 EUR et 25 000 DZD.
 * Une ligne ne precise que ce qui la distingue de ce modele.
 */
function purchase(Company $company, array $data = [], string $as = 'owner')
{
    $data['items'] = array_map(fn (array $item) => [
        'product_id' => $item['product_id'] ?? boxedProduct($company),
        'unit_id' => unit('ctn'), 'quantity' => '10', 'unit_price' => '10', ...$item,
    ], $data['items'] ?? [[]]);

    return $company->post('purchases', [
        'supplier_id' => $data['supplier_id'] ?? supplier($company),
        'order_date' => '2026-12-20', 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'status' => 'ordered', ...$data,
    ], $as);
}

/** Somme exacte d'une ou plusieurs colonnes. */
function sumOf(array $rows, string ...$columns): string
{
    return (string) array_reduce($rows, fn (BigDecimal $sum, array $row) => array_reduce(
        $columns, fn (BigDecimal $sum, string $column) => $sum->plus($row[$column]), $sum
    ), BigDecimal::zero()->toScale(6));
}

/** Depense de 100 000 DZD ; chaque test ne precise que ce qui l'interesse. */
function expense(Company $company, array $data = [], string $as = 'owner')
{
    return $company->post('expenses', [
        'expense_category_id' => $data['expense_category_id'] ?? category('travel-accommodation'),
        'expense_date' => '2026-12-21', 'currency_id' => currency('DZD'), 'amount' => '100000', ...$data,
    ], $as);
}

function category(string $slug): string
{
    return DB::table('expense_categories')->whereNull('workspace_id')->where('slug', $slug)->value('id');
}

/** Ligne d'un seul produit a la piece. */
function line(Company $company, string $name, string $quantity, string $price, array $product = []): array
{
    return ['product_id' => boxedProduct($company, ['name' => $name, ...$product]), 'unit_id' => unit('pcs'), 'quantity' => $quantity, 'unit_price' => $price];
}
