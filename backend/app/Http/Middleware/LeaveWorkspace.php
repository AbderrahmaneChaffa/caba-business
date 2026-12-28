<?php

namespace App\Http\Middleware;

use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Http\Request;

/**
 * Une requete n'herite jamais de l'espace de la precedente, meme si un meme processus PHP les sert toutes
 * les deux. ResolveTenant etablit ensuite le sien, apres verification.
 */
class LeaveWorkspace
{
    public function handle(Request $request, Closure $next)
    {
        CurrentWorkspace::leave();

        return $next($request);
    }
}
