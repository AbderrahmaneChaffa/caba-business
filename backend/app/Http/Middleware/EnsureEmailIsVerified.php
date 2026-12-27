<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;

class EnsureEmailIsVerified
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->user()?->hasVerifiedEmail()) {
            throw new ApiException(403, 'EMAIL_NOT_VERIFIED', 'Your email address is not verified.');
        }

        return $next($request);
    }
}
