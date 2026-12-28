<?php

namespace App\Http\Middleware;

use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Http\Request;

/**
 * Compte d'un acheteur de Caba Market. Des ici, la base ne montre que ses commandes et ses adresses, meme si une
 * requete oubliait de les filtrer. Ces pages restent ouvertes quand la place de marche est fermee.
 */
class EnterMarketAccount
{
    public function handle(Request $request, Closure $next)
    {
        CurrentWorkspace::enterMarket($request->user());

        return $next($request);
    }
}
