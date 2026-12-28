<?php

namespace App\Services;

use App\Models\Plan;
use App\Models\Role;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\WorkspaceSetting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Cree un workspace utilisable : proprietaire, parametres et abonnement d'essai, ou rien du tout.
 */
class WorkspaceProvisioner
{
    /**
     * @param  array<string, mixed>  $attributes
     */
    public function create(User $owner, array $attributes): Workspace
    {
        return DB::transaction(function () use ($owner, $attributes) {
            $role = Role::where('name', 'owner')->whereNull('workspace_id')->first();
            $plan = Plan::where('slug', config('billing.trial_plan'))->where('is_active', true)->first();

            if (!$role || !$plan) {
                throw new RuntimeException('Donnees de reference absentes (role owner ou plan d\'essai). Lancez : php artisan db:seed');
            }

            $trialEndsAt = now()->addDays($plan->trial_days);

            $workspace = Workspace::create([
                'slug' => ltrim(Str::slug($attributes['name']) . '-' . Str::lower(Str::random(6)), '-'),
                'default_currency' => 'DZD',
                'default_locale' => $owner->locale,
                'timezone' => $owner->timezone,
                ...array_filter($attributes, fn ($value) => $value !== null),
                'owner_id' => $owner->id,
                'status' => 'trial',
                'trial_ends_at' => $trialEndsAt,
            ]);

            WorkspaceMember::create([
                'workspace_id' => $workspace->id,
                'user_id' => $owner->id,
                'role_id' => $role->id,
                'status' => 'active',
                'joined_at' => now(),
            ]);
            $owner->becomeMerchant();

            WorkspaceSetting::create(['workspace_id' => $workspace->id]);

            $workspace->subscriptions()->create([
                'plan_id' => $plan->id,
                'status' => 'trial',
                'billing_cycle' => 'monthly',
                'amount' => 0,
                'currency' => $plan->currency,
                'trial_ends_at' => $trialEndsAt,
                'starts_at' => now(),
                'ends_at' => $trialEndsAt,
            ]);

            return $workspace;
        });
    }
}
