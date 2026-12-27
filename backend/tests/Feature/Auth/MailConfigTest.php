<?php

use App\Notifications\ResetPassword;
use App\Notifications\VerifyEmail;
use App\Notifications\WorkspaceInvitation;
use Illuminate\Contracts\Queue\ShouldQueue;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;

/** Transport SMTP construit par Laravel a partir de config/mail.php pour ces variables. */
function smtpTransport(array $variables): EsmtpTransport
{
    $previous = [];
    foreach ($variables as $name => $value) {
        $previous[$name] = $_SERVER[$name] ?? null;
        $_SERVER[$name] = $value;
    }

    try {
        $smtp = (require config_path('mail.php'))['mailers']['smtp'];
    } finally {
        foreach ($previous as $name => $value) {
            if ($value === null) {
                unset($_SERVER[$name]);
            } else {
                $_SERVER[$name] = $value;
            }
        }
    }

    return app('mail.manager')->createSymfonyTransport($smtp);
}

test('MAIL_ENCRYPTION=ssl chiffre la connexion des son ouverture', function () {
    $transport = smtpTransport(['MAIL_HOST' => 'smtp.example.test', 'MAIL_PORT' => '465', 'MAIL_ENCRYPTION' => 'ssl']);

    expect((string) $transport)->toBe('smtps://smtp.example.test');
});

test('MAIL_ENCRYPTION=tls refuse un serveur qui ne chiffre pas', function () {
    $transport = smtpTransport(['MAIL_HOST' => 'smtp.example.test', 'MAIL_PORT' => '587', 'MAIL_ENCRYPTION' => 'tls']);

    expect((string) $transport)->toBe('smtp://smtp.example.test:587')
        ->and($transport->isTlsRequired())->toBeTrue();
});

test('le serveur SMTP ne peut pas bloquer le worker au-dela de son delai', function () {
    $transport = smtpTransport(['MAIL_HOST' => 'smtp.example.test', 'MAIL_PORT' => '587']);

    expect($transport->getStream()->getTimeout())->toBeLessThan(60);
});

test('un e-mail en echec est retente apres un delai', function (string $notification) {
    $defaults = (new ReflectionClass($notification))->getDefaultProperties();

    expect(is_subclass_of($notification, ShouldQueue::class))->toBeTrue()
        ->and($defaults['tries'])->toBe(4)
        ->and((new ReflectionClass($notification))->newInstanceWithoutConstructor()->backoff())->toBe([30, 120, 600]);
})->with([VerifyEmail::class, ResetPassword::class, WorkspaceInvitation::class]);
