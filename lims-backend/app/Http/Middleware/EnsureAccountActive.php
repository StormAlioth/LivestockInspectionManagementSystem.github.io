<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Runs on every logged-in request. If an admin deactivates an account (LIMS_01_04_07),
 * the person is kicked out on their very next click, not only at their next login.
 */
class EnsureAccountActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->account_status !== 'ACTIVE') {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
            }
            return response()->json(['message' => 'This account has been deactivated.'], 403);
        }

        return $next($request);
    }
}
