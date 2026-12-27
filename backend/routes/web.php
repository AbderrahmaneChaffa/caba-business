<?php

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| Here is where you can register web routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| contains the "web" middleware group. Enjoy building your API!
|
*/

// ========================================================================
// SPA FALLBACK (React App)
// ========================================================================
Route::get('/{any}', function () {
    return view('app');
})->where('any', '^(?!api(?:/|$)|sanctum(?:/|$)).*')->name('app');

// ========================================================================
// AUTHENTICATION (Web)
// ========================================================================
Route::middleware('guest')->group(function () {
    Route::get('/login', function () {
        return view('app');
    })->name('login');

    Route::get('/register', function () {
        return view('app');
    })->name('register');

    Route::get('/password/reset', function () {
        return view('app');
    })->name('password.request');

    Route::get('/password/reset/{token}', function () {
        return view('app');
    })->name('password.reset');

    Route::get('/email/verify', function () {
        return view('app');
    })->name('verification.notice');
});

// ========================================================================
// WORKSPACE SELECTION
// ========================================================================
Route::middleware('auth')->group(function () {
    Route::get('/workspace/select', function () {
        return view('app');
    })->name('workspace.select');

    Route::post('/workspace/{workspace}/switch', function () {
        return redirect()->route('app');
    })->name('workspace.switch.web');
});

// ========================================================================
// ADMIN PANEL
// ========================================================================
Route::middleware(['auth', 'admin'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/', function () {
        return view('app');
    })->name('dashboard');

    Route::get('/workspaces', function () {
        return view('app');
    })->name('workspaces');

    Route::get('/users', function () {
        return view('app');
    })->name('users');
});