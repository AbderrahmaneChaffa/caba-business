<?php

namespace App\Demo;

use App\Models\Plan;
use App\Models\Role;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Services\TwoFactor;
use App\Services\WorkspaceProvisioner;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Comptes de demonstration et leur espace. Les adresses finissent par « .test » : ce domaine est
 * reserve aux essais et ne peut appartenir a personne.
 */
class DemoAccounts
{
    /** Ignore par Git, hors du site public. */
    public const FILE = 'demo/comptes-demo.txt';

    public const WORKSPACE = 'Caba Démo (données fictives)';

    public const DOMAIN = 'demo.caba.test';

    /** Administre la plateforme et n'appartient a aucun espace. [nom, adresse] */
    public const SUPER_ADMIN = ['SuperAdmin Demo', 'superadmin@' . self::DOMAIN];

    /** role => [nom, adresse] */
    public const MEMBERS = [
        'owner' => ['Owner Demo', 'owner@demo.caba.test'],
        'admin' => ['Admin Demo', 'admin@demo.caba.test'],
        'manager' => ['Manager Demo', 'manager@demo.caba.test'],
        'staff' => ['Staff Demo', 'staff@demo.caba.test'],
        'accountant' => ['Accountant Demo', 'accountant@demo.caba.test'],
    ];

    /** Achete sur Caba Market. Il n'existe qu'avec l'entreprise complete (demo:install). [nom, adresse] */
    public const BUYER = ['Client Demo', 'client@' . self::DOMAIN];

    /** @var array<string, string> adresse => mot de passe, repris du fichier local */
    private array $passwords = [];

    public function __construct(private readonly WorkspaceProvisioner $provisioner, private readonly TwoFactor $twoFactor)
    {
    }

    /**
     * @return array{Workspace, array<string, User>, User}
     */
    public function prepare(bool $resetPasswords): array
    {
        $this->passwords = $this->readPasswords();

        $prepared = DB::transaction(function () use ($resetPasswords) {
            $users = $this->members($resetPasswords);

            return [$this->workspace($users), $users, $this->superAdmin($resetPasswords)];
        });

        $this->writePasswords();

        return $prepared;
    }

    /**
     * Les memes comptes, un acheteur en plus, et l'espace de l'entreprise complete. Aucun mot de passe existant
     * n'est change.
     *
     * @return array{Workspace, array<string, User>, User, User}
     */
    public function prepareCompany(): array
    {
        $this->passwords = $this->readPasswords();

        $prepared = DB::transaction(function () {
            $users = $this->members(false);

            return [$this->company($users), $users, $this->superAdmin(false), $this->account(...[...self::BUYER, false, 'customer'])];
        });

        $this->writePasswords();

        return $prepared;
    }

    /** @return array<string, User> role => compte */
    private function members(bool $reset): array
    {
        return array_map(fn (array $member) => $this->account(...[...$member, $reset]), self::MEMBERS);
    }

    /** Sa double authentification s'active a sa premiere connexion, comme pour un vrai SuperAdmin. */
    private function superAdmin(bool $reset): User
    {
        $user = $this->account(...[...self::SUPER_ADMIN, $reset]);
        if (!$user->is_super_admin) {
            $user->forceFill(['is_super_admin' => true])->save();
        }
        if ($reset) {
            $this->twoFactor->disable($user);
        }

        return $user;
    }

    private function account(string $name, string $email, bool $reset, string $account = 'merchant'): User
    {
        $user = User::where('email', $email)->first();

        if (!$user || $reset) {
            $this->passwords[$email] = Str::password(20, symbols: false) . '-' . random_int(10, 99);
        }

        if (!$user) {
            return User::create([
                'name' => $name,
                'email' => $email,
                'password' => Hash::make($this->passwords[$email]),
                'locale' => 'fr',
                'timezone' => 'Africa/Algiers',
                'account' => $account,
                // Aucune boite aux lettres n'existe pour ces adresses : elles sont confirmees ici
                'email_verified_at' => now(),
            ])->refresh();
        }

        if ($reset) {
            $user->update(['password' => Hash::make($this->passwords[$email])]);
            $user->tokens()->delete();
        } elseif (!Hash::check($this->passwords[$email] ?? '', $user->password)) {
            $this->passwords[$email] = '(inconnu : relancez avec --reset-passwords)';
        }

        return $user;
    }

    /**
     * @param  array<string, User>  $users
     */
    private function workspace(array $users): Workspace
    {
        $workspace = Workspace::where('owner_id', $users['owner']->id)->where('slug', '!=', DemoWorkspace::SLUG)->first();

        if (!$workspace) {
            $workspace = $this->provisioner->create($users['owner'], ['name' => self::WORKSPACE]);
            $this->subscribe($workspace);
        }
        $this->join($workspace, $users);

        return $workspace;
    }

    /**
     * @param  array<string, User>  $users
     */
    private function company(array $users): Workspace
    {
        $workspace = DemoWorkspace::find();

        if (!$workspace) {
            $workspace = $this->provisioner->create($users['owner'], ['name' => DemoWorkspace::NAME, 'slug' => DemoWorkspace::SLUG]);
            $this->subscribe($workspace);
            // Son activite commence il y a onze mois
            $workspace->forceFill(['created_at' => now()->subDays(DemoWorkspace::AGE)])->save();
        } elseif ($workspace->owner_id !== $users['owner']->id) {
            throw new RuntimeException('Refuse : un autre compte utilise deja l\'adresse de l\'espace de demonstration.');
        }
        $this->join($workspace, $users);

        return $workspace;
    }

    /**
     * @param  array<string, User>  $users
     */
    private function join(Workspace $workspace, array $users): void
    {
        foreach ($users as $role => $user) {
            WorkspaceMember::firstOrCreate(
                ['workspace_id' => $workspace->id, 'user_id' => $user->id],
                ['role_id' => Role::where('name', $role)->whereNull('workspace_id')->value('id'), 'status' => 'active', 'joined_at' => now()],
            );
        }
    }

    /** L'offre Business : toutes les fonctions sont visibles, et cinq membres y tiennent. */
    private function subscribe(Workspace $workspace): void
    {
        $plan = Plan::where('slug', 'business')->firstOrFail();

        $workspace->subscriptions()->update([
            'plan_id' => $plan->id,
            'status' => 'active',
            'amount' => $plan->price_monthly,
            'trial_ends_at' => null,
            'ends_at' => now()->addYear(),
        ]);
        $workspace->update(['status' => 'active', 'trial_ends_at' => null]);
    }

    /**
     * @return array<string, string>
     */
    private function readPasswords(): array
    {
        preg_match_all('/^\S.*\| (\S+@\S+)\s+\| (.+)$/m', (string) Storage::disk('local')->get(self::FILE), $lines);

        return array_combine($lines[1], array_map('trim', $lines[2]));
    }

    private function writePasswords(): void
    {
        $lines = ['Comptes de demonstration de Caba Business. Usage local seulement, ne pas partager.', ''];

        foreach ([self::SUPER_ADMIN, ...array_values(self::MEMBERS), self::BUYER] as [$name, $email]) {
            // L'acheteur n'existe pas encore apres « demo:setup »
            if (!isset($this->passwords[$email])) {
                continue;
            }
            $lines[] = sprintf('%-16s | %-28s | %s', $name, $email, $this->passwords[$email]);
        }

        Storage::disk('local')->put(self::FILE, implode(PHP_EOL, $lines) . PHP_EOL);
    }
}
