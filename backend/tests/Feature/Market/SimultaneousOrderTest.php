<?php

use App\Models\SystemSetting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';

/*
 * Deux vraies connexions : les donnees doivent etre enregistrees, donc hors de la transaction du test. D'ou ce
 * fichier a part, sans aucune preparation commune.
 */
test('deux acheteurs simultanes ne prennent pas la meme derniere piece', function () {
    Storage::fake('media');
    Notification::fake();
    config(['database.connections.first' => config('database.connections.pgsql'), 'database.connections.second' => config('database.connections.pgsql')]);
    $usual = DB::getDefaultConnection();
    DB::setDefaultConnection('first');
    app('auth')->forgetGuards();
    $company = Company::create();

    try {
        openStore($company);
        $watch = publish($company, ['stock' => '1']);
        $buy = fn (string $phone) => order([wants($watch)], ['contact_phone' => $phone, 'expected_total' => '2900']);

        DB::connection('first')->beginTransaction();
        $buy('0550 00 00 01')->assertCreated(); // premier acheteur, pas encore enregistre pour de bon

        DB::setDefaultConnection('second');
        DB::statement("SET lock_timeout = '300ms'");
        $buy('0550 00 00 02')->assertStatus(500); // le second attend : il n'a rien pu lire de perime
        // Une vente en boutique attend de la meme facon
        sale($company, ['customer_id' => null, 'items' => [['product_id' => $watch['product']['id']]], 'payment' => cash('150')])->assertStatus(500);

        DB::connection('first')->commit();
        $buy('0550 00 00 02')->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');
        sale($company, ['customer_id' => null, 'items' => [['product_id' => $watch['product']['id']]], 'payment' => cash('150')])->assertUnprocessable();
        expect(DB::table('market_orders')->where('workspace_id', $company->workspace->id)->count())->toBe(1);
    } finally {
        while (DB::connection('first')->transactionLevel() > 0) {
            DB::connection('first')->rollBack();
        }
        DB::setDefaultConnection('first');
        SystemSetting::where('key', 'market_open')->delete();
        $checkouts = DB::table('market_orders')->where('workspace_id', $company->workspace->id)->pluck('checkout_id');
        forget($company);
        DB::table('market_checkouts')->whereIn('id', $checkouts)->delete();
        DB::purge('first');
        DB::purge('second');
        DB::setDefaultConnection($usual);
    }
});
