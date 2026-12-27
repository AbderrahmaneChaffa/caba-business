<?php

namespace App\Demo;

use App\Models\Announcement;
use App\Models\Plan;
use App\Models\PlatformLog;
use App\Models\SupportAccess;
use App\Models\User;
use App\Models\Workspace;
use App\Services\WorkspaceProvisioner;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Entreprises fictives, pour que l'administration ait des situations variees a montrer. Elles sont
 * vides : aucun achat ni aucune depense n'est invente pour elles. Personne ne connait leurs mots de passe.
 */
class DemoPlatform
{
    /** compte => [personne, entreprise, offre, periode, etat de l'abonnement, etat de l'espace, semaines depuis l'inscription, jours avant l'echeance] */
    private const COMPANIES = [
        'atlas' => ['Yacine Atlas', 'Import Atlas (démo)', 'pro', 'monthly', 'active', 'active', 11, 18],
        'sahara' => ['Samia Sahara', 'Sahara Textile (démo)', 'starter', 'yearly', 'active', 'active', 9, 300],
        'medina' => ['Nour Médina', 'Médina Cosmétiques (démo)', 'starter', 'monthly', 'trial', 'trial', 1, 3],
        'oran' => ['Farid Oran', 'Oran Électro (démo)', 'starter', 'monthly', 'trial', 'trial', 0, 13],
        'djurdjura' => ['Lynda Djurdjura', 'Djurdjura Maison (démo)', 'starter', 'monthly', 'expired', 'trial', 7, -30],
        'rhumel' => ['Hakim Rhumel', 'Rhumel Auto Pièces (démo)', 'pro', 'monthly', 'past_due', 'suspended', 6, -10],
        'mitidja' => ['Rania Mitidja', 'Mitidja Jouets (démo)', 'free', 'monthly', 'active', 'active', 4, 330],
        'seybouse' => ['Adel Seybouse', 'Seybouse Sport (démo)', 'starter', 'monthly', 'cancelled', 'cancelled', 10, -20],
    ];

    private int $created = 0;

    public function __construct(private readonly WorkspaceProvisioner $provisioner)
    {
    }

    /** @return int nombre d'elements ajoutes */
    public function run(User $superAdmin, Workspace $demo): int
    {
        DB::transaction(function () use ($superAdmin, $demo): void {
            foreach (self::COMPANIES as $account => $company) {
                $this->company("{$account}@" . DemoAccounts::DOMAIN, $superAdmin, ...$company);
            }
            $this->accounts($superAdmin);
            $this->announcement($superAdmin);
            $this->supportRequest($superAdmin, $demo);
        });

        return $this->created;
    }

    private function company(string $email, User $superAdmin, string $person, string $name, string $plan, string $cycle, string $status, string $state, int $weeks, int $days): void
    {
        if (User::where('email', $email)->exists()) {
            return;
        }
        $since = CarbonImmutable::now()->subWeeks($weeks);
        $owner = $this->user($person, $email, $since, ['email_verified_at' => $since, 'last_login_at' => $status === 'active' ? now()->subDays($weeks % 4) : $since->addDays(2)->min(now())]);
        $workspace = $this->provisioner->create($owner, ['name' => $name]);
        $plan = Plan::where('slug', $plan)->firstOrFail();
        $endsAt = now()->addDays($days);

        $workspace->subscriptions()->update([
            'plan_id' => $plan->id,
            'status' => $status,
            'billing_cycle' => $cycle,
            'amount' => $status === 'trial' ? 0 : ($cycle === 'yearly' ? $plan->price_yearly : $plan->price_monthly),
            'starts_at' => $since,
            'ends_at' => $endsAt,
            'trial_ends_at' => $status === 'trial' ? $endsAt : null,
            'cancelled_at' => $status === 'cancelled' ? $endsAt : null,
        ]);
        $workspace->forceFill(['status' => $state, 'trial_ends_at' => $state === 'trial' ? $endsAt : null, 'created_at' => $since])->save();
        if ($state === 'suspended') {
            PlatformLog::record(PlatformLog::ADMIN, 'workspace_suspended', $workspace, ['demo' => true], 'Exemple fictif : paiement en retard', $superAdmin);
        }
        $this->created++;
    }

    /** Un compte jamais confirme et un compte suspendu : les deux cas que le support rencontre. */
    private function accounts(User $superAdmin): void
    {
        $since = CarbonImmutable::now()->subWeeks(3);
        $unverified = 'non-confirme@' . DemoAccounts::DOMAIN;
        if (!User::where('email', $unverified)->exists()) {
            $this->user('Compte Non Confirmé', $unverified, $since, ['email_verified_at' => null]);
            $this->created++;
        }
        $suspended = 'suspendu@' . DemoAccounts::DOMAIN;
        if (!User::where('email', $suspended)->exists()) {
            $user = $this->user('Compte Suspendu', $suspended, $since, ['email_verified_at' => $since, 'is_active' => false]);
            PlatformLog::record(PlatformLog::ADMIN, 'user_suspended', $user, ['demo' => true], 'Exemple fictif : usage signalé', $superAdmin);
            $this->created++;
        }
    }

    /** Terminee : une annonce en cours s'afficherait aussi dans les espaces reels de cette base. */
    private function announcement(User $superAdmin): void
    {
        if (Announcement::where('created_by', $superAdmin->id)->exists()) {
            return;
        }
        Announcement::create([
            'level' => 'info',
            'title' => ['fr' => 'Maintenance terminée (démo)', 'ar' => 'انتهت الصيانة (تجريبي)', 'en' => 'Maintenance finished (demo)'],
            'body' => ['fr' => 'Exemple d’annonce passée. Elle ne s’affiche plus nulle part.', 'ar' => 'مثال على إعلان سابق لم يعد يظهر.', 'en' => 'Example of a past announcement. It is no longer shown.'],
            'starts_at' => now()->subDays(8),
            'ends_at' => now()->subDays(7),
            'created_by' => $superAdmin->id,
        ]);
        $this->created++;
    }

    /** En attente : Owner Demo peut l'accepter ou la refuser dans ses parametres. */
    private function supportRequest(User $superAdmin, Workspace $demo): void
    {
        if (SupportAccess::where('workspace_id', $demo->id)->exists()) {
            return;
        }
        $access = SupportAccess::create(['workspace_id' => $demo->id, 'requested_by' => $superAdmin->id, 'reason' => 'Exemple fictif : vérifier le coût de revient du voyage à Istanbul']);
        PlatformLog::record(PlatformLog::ADMIN, 'support_requested', $access, ['demo' => true], $access->reason, $superAdmin);
        $this->created++;
    }

    /** @param  array<string, mixed>  $state */
    private function user(string $name, string $email, CarbonImmutable $since, array $state): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => Hash::make(Str::random(40)), 'locale' => 'fr', 'timezone' => 'Africa/Algiers']);
        $user->forceFill([...$state, 'created_at' => $since])->save();

        return $user->refresh();
    }
}
