<?php

namespace App\Console\Commands;

use App\Models\PlatformLog;
use App\Models\User;
use App\Services\TwoFactor;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Seule facon de donner ou de retirer le role SuperAdmin : il faut un acces au serveur. */
class PlatformAdmin extends Command
{
    protected $signature = 'platform:admin {action : grant, revoke, reset-2fa ou list} {email?}';

    protected $description = 'Donne ou retire le role SuperAdmin, ou reinitialise sa double authentification';

    public function handle(TwoFactor $twoFactor): int
    {
        $action = $this->argument('action');
        if ($action === 'list') {
            $this->table(['Nom', 'Adresse', 'Double authentification'], User::where('is_super_admin', true)->get()->map(fn (User $user) => [$user->name, $user->email, $user->hasTwoFactor() ? 'oui' : 'a activer']));

            return self::SUCCESS;
        }

        $user = User::where('email', mb_strtolower((string) $this->argument('email')))->first();
        if (!$user || !in_array($action, ['grant', 'revoke', 'reset-2fa'], true)) {
            $this->error($user ? 'Action inconnue : grant, revoke, reset-2fa ou list.' : 'Aucun compte avec cette adresse.');

            return self::FAILURE;
        }
        if ($action === 'grant' && (!$user->is_active || !$user->hasVerifiedEmail())) {
            $this->error('Ce compte est suspendu ou son adresse n\'est pas confirmee.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($action, $user, $twoFactor) {
            match ($action) {
                'reset-2fa' => $twoFactor->disable($user),
                default => $user->forceFill(['is_super_admin' => $action === 'grant'])->save(),
            };
            // Les sessions deja ouvertes n'heritent pas du changement
            $user->tokens()->delete();
            PlatformLog::record(PlatformLog::SECURITY, match ($action) {
                'grant' => 'admin_granted',
                'revoke' => 'admin_revoked',
                default => 'two_factor_reset',
            }, $user, ['origin' => 'server']);
        });
        $this->info(match ($action) {
            'grant' => "{$user->email} administre maintenant la plateforme. La double authentification sera demandee a la prochaine connexion.",
            'revoke' => "{$user->email} n'administre plus la plateforme.",
            default => "Double authentification reinitialisee pour {$user->email}.",
        });

        return self::SUCCESS;
    }
}
