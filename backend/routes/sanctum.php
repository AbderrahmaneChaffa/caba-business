<?php

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Sanctum Routes
|--------------------------------------------------------------------------
|
| These routes are used by Laravel Sanctum for SPA authentication.
|
*/

Route::middleware(['web'])->group(function () {
    // CSRF Cookie
    Route::get('/sanctum/csrf-cookie', function () {
        return response()->json(['message' => 'CSRF cookie set.']);
    })->name('sanctum.csrf-cookie');
});