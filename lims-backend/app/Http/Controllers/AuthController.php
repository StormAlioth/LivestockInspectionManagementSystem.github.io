<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Throwable;

class AuthController extends Controller
{
    /** Sign-up page (LIMS_01_01). Creates an ACTIVE farmer with no farm; an admin assigns the farm later. */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:150'],
            'email'     => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
            'username'  => ['required', 'string', 'min:3', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/', 'unique:users,username'],
            // ASSUMPTION: adjust to the exact password rule in your requirements document.
            'password'  => ['required', 'confirmed', Password::min(8)->letters()->mixedCase()->numbers()],
        ]);

        $user = DB::transaction(function () use ($data) {
            $user = new User();
            $user->full_name     = $data['full_name'];
            $user->email         = $data['email'];
            $user->username      = $data['username'];
            $user->password_hash = Hash::make($data['password']);   // bcrypt, $2y$ form
            $user->save();                                          // role/status/farm_id use the DB defaults

            // Tell every active admin that a farmer is waiting for a farm.
            $rows = DB::table('users')
                ->where('role', 'ADMIN')->where('account_status', 'ACTIVE')
                ->pluck('user_id')
                ->map(fn ($adminId) => [
                    'user_id'      => $adminId,
                    'category'     => 'SYSTEM',
                    'title'        => 'Farmer waiting for a farm',
                    'message'      => $user->full_name . ' registered and has no farm assigned yet.',
                    'related_type' => 'USER',
                    'related_id'   => $user->user_id,
                ])->all();
            if ($rows) {
                DB::table('notifications')->insert($rows);
            }

            return $user;
        });

        $this->audit($request, 'REGISTER', $user->user_id);

        return response()->json(['message' => 'Account created. You can now sign in.'], 201);
    }

    /** Login page: accepts an email OR a username (UI 5.1). */
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'login'    => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        // The database collation is case-insensitive, so "AHMAD" matches "ahmad".
        $user = User::where('email', $data['login'])->orWhere('username', $data['login'])->first();

        // Same message for "no such user" and "wrong password" so the form never reveals which accounts exist.
        if (! $user || ! Hash::check($data['password'], $user->password_hash)) {
            $this->audit($request, 'LOGIN_FAILED', null, ['login' => $data['login']]);
            throw ValidationException::withMessages(['login' => ['Incorrect email/username or password.']]);
        }

        // Checked only AFTER the password is right, so it does not leak which accounts are deactivated.
        if (! $user->isActive()) {
            $this->audit($request, 'LOGIN_BLOCKED_INACTIVE', $user->user_id);
            return response()->json(['message' => 'This account has been deactivated. Please contact the administrator.'], 403);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        // Setting updated_at to itself stops MariaDB's ON UPDATE from treating a login as a profile edit.
        DB::table('users')->where('user_id', $user->user_id)
            ->update(['last_login_at' => now(), 'updated_at' => DB::raw('updated_at')]);

        $this->audit($request, 'LOGIN', $user->user_id);

        return response()->json(['user' => $this->payload($user)]);
    }

    /** Who am I? The frontend calls this on page load to restore the logged-in state. */
    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $this->payload($request->user())]);
    }

    public function logout(Request $request): JsonResponse
    {
        $userId = $request->user()?->user_id;

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        $this->audit($request, 'LOGOUT', $userId);

        return response()->json(['message' => 'Logged out.']);
    }

    /** Only the fields the frontend needs. Never farm details (those are admin-only). */
    private function payload(User $user): array
    {
        return [
            'user_id'       => $user->user_id,
            'full_name'     => $user->full_name,
            'email'         => $user->email,
            'username'      => $user->username,
            'role'          => $user->role,
            'farm_id'       => $user->farm_id,
            // true = show a "waiting for the admin to assign your farm" screen instead of empty pages
            'awaiting_farm' => $user->role === 'FARMER' && $user->farm_id === null,
        ];
    }

    private function audit(Request $request, string $action, ?int $userId, ?array $details = null): void
    {
        try {
            DB::table('audit_logs')->insert([
                'user_id'     => $userId,
                'action'      => $action,
                'entity_type' => $userId ? 'users' : null,
                'entity_id'   => $userId,
                'details'     => $details ? json_encode($details) : null,
                'ip_address'  => $request->ip(),
            ]);
        } catch (Throwable $e) {
            report($e);   // an audit-log problem must never stop someone from logging in
        }
    }
}
