<?php

use Illuminate\Support\Str;

require_once __DIR__ . '/../Market/helpers.php';

/** Un retour a la ligne dans une adresse ajouterait une commande au dialogue avec le serveur d'envoi. */
it('refuse une adresse e-mail qui contient un retour a la ligne, partout ou l\'application en recoit une', function (string $address) {
    $company = Company::create();
    openMarket();
    $refused = fn ($answer, string $field = 'email') => $answer->assertStatus(422)->assertJsonPath("errors.{$field}", fn ($errors) => !empty($errors));

    $refused($this->postJson('/api/v1/auth/register', ['name' => 'Yacine', 'email' => $address, 'password' => 'Motdepasse-2026!', 'password_confirmation' => 'Motdepasse-2026!']));
    $refused($this->postJson('/api/v1/auth/forgot-password', ['email' => $address]));
    $refused($this->postJson('/api/v1/market/orders', ['contact_email' => $address], ['Idempotency-Key' => (string) Str::uuid()]), 'contact_email');
    $refused($company->post('customers', ['name' => 'Karim', 'email' => $address]));
    $refused($company->post('invitations', ['email' => $address]));
})->with([
    'nom entre guillemets' => "\"a\r\nRCPT TO:<x@example.com>\"@example.com",
    'commentaire' => "a(\r\nDATA)@example.com",
    'adresse IP' => "a@[127.0.0.1\r\nDATA]",
    'en-tete ajoute' => "a@example.com\nBcc: x@example.com",
]);
