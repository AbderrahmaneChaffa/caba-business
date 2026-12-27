<?php

use App\Models\Currency;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;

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
        config(['workspace.id' => null]);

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
        config(['workspace.id' => null]);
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
