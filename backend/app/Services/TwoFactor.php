<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

/**
 * Double authentification par application (Google Authenticator, Microsoft Authenticator, Aegis…) :
 * codes a 6 chiffres renouveles toutes les 30 secondes, selon la RFC 6238.
 */
class TwoFactor
{
    private const PERIOD = 30;

    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    private const RECOVERY_CODES = 10;

    /** Essais par quart d'heure. */
    private const ATTEMPTS = 10;

    /**
     * Prepare un secret. Rien n'est exige a la connexion tant qu'un premier code ne l'a pas confirme.
     *
     * @return array{secret: string, uri: string, recovery_codes: list<string>}
     */
    public function prepare(User $user): array
    {
        $secret = $this->encode(random_bytes(20));
        $codes = array_map(fn () => Str::lower(Str::random(5) . '-' . Str::random(5)), range(1, self::RECOVERY_CODES));
        $user->forceFill([
            'two_factor_secret' => encrypt($secret),
            'two_factor_recovery_codes' => array_map($this->hash(...), $codes),
            'two_factor_confirmed_at' => null,
        ])->save();

        $issuer = rawurlencode(config('app.name'));
        $uri = "otpauth://totp/{$issuer}:" . rawurlencode($user->email) . "?secret={$secret}&issuer={$issuer}&algorithm=SHA1&digits=6&period=" . self::PERIOD;

        return ['secret' => $secret, 'uri' => $uri, 'recovery_codes' => $codes];
    }

    public function confirm(User $user, string $code): bool
    {
        $this->countAttempt($user);
        if (!$user->two_factor_secret || !$this->matches($user, $code)) {
            return false;
        }
        $user->forceFill(['two_factor_confirmed_at' => now()])->save();

        return true;
    }

    /** Code de l'application, ou code de secours, qui ne sert alors qu'une fois. */
    public function verify(User $user, string $code): bool
    {
        $this->countAttempt($user);
        $valid = $this->matches($user, $code) || $this->useRecoveryCode($user, $code);
        if ($valid) {
            RateLimiter::clear(self::attemptsKey($user));
        }

        return $valid;
    }

    public function disable(User $user): void
    {
        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
    }

    public function currentCode(string $secret, int $offset = 0): string
    {
        return $this->code($secret, intdiv(now()->timestamp, self::PERIOD) + $offset);
    }

    /** Un code n'a que six chiffres : le nombre d'essais est limite par compte, quelle que soit l'adresse IP. */
    private function countAttempt(User $user): void
    {
        $key = self::attemptsKey($user);
        if (RateLimiter::tooManyAttempts($key, self::ATTEMPTS)) {
            throw new TooManyRequestsHttpException(RateLimiter::availableIn($key));
        }
        RateLimiter::hit($key, 900);
    }

    public static function attemptsKey(User $user): string
    {
        return "two-factor-attempts:{$user->id}";
    }

    private function matches(User $user, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code);
        $secret = decrypt($user->two_factor_secret);
        $now = intdiv(now()->timestamp, self::PERIOD);

        // L'horloge du telephone peut avoir une periode d'ecart
        foreach ([$now, $now - 1, $now + 1] as $step) {
            if (hash_equals($this->code($secret, $step), $code)) {
                // Un code deja utilise est refuse : l'avoir vu par-dessus l'epaule ne suffit pas. La cle en fait
                // partie : le code d'un telephone tout juste remplace n'a jamais servi
                return Cache::add('two-factor:' . $this->hash("{$user->id} {$secret} {$step}"), true, self::PERIOD * 4);
            }
        }

        return false;
    }

    private function useRecoveryCode(User $user, string $code): bool
    {
        $hash = $this->hash(Str::lower(trim($code)));
        $left = array_values(array_filter($user->two_factor_recovery_codes ?? [], fn (string $known) => !hash_equals($known, $hash)));
        if (count($left) === count($user->two_factor_recovery_codes ?? [])) {
            return false;
        }
        $before = json_encode($user->two_factor_recovery_codes);

        // Deux connexions simultanees avec le meme code : une seule passe
        return User::whereKey($user->id)->where('two_factor_recovery_codes', $before)->update(['two_factor_recovery_codes' => json_encode($left)]) === 1;
    }

    private function hash(string $code): string
    {
        return hash_hmac('sha256', $code, config('app.key'));
    }

    private function code(string $secret, int $step): string
    {
        $digest = hash_hmac('sha1', pack('J', $step), $this->decode($secret), true);
        $offset = ord($digest[19]) & 0xF;
        $value = unpack('N', substr($digest, $offset, 4))[1] & 0x7FFFFFFF;

        return str_pad((string) ($value % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    private function encode(string $bytes): string
    {
        $bits = implode('', array_map(fn (string $byte) => str_pad(decbin(ord($byte)), 8, '0', STR_PAD_LEFT), str_split($bytes)));

        return implode('', array_map(fn (string $five) => self::ALPHABET[bindec(str_pad($five, 5, '0'))], str_split($bits, 5)));
    }

    private function decode(string $secret): string
    {
        $bits = implode('', array_map(fn (string $letter) => str_pad(decbin(strpos(self::ALPHABET, $letter)), 5, '0', STR_PAD_LEFT), str_split($secret)));

        return implode('', array_map(fn (string $byte) => chr(bindec($byte)), array_filter(str_split($bits, 8), fn (string $byte) => strlen($byte) === 8)));
    }
}
