<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Models\User;
use App\Support\Audit;
use App\Support\FarmRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/** User & Account Management (LIMS_01_04). Every route using this controller is ADMIN-only. */
class UserController extends Controller
{
    /** Table of users: ID, name, email, role, farm, status (01_04_02, 01_04_03). */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search'   => ['nullable', 'string', 'max:100'],
            'role'     => ['nullable', Rule::in(['ADMIN', 'FARMER'])],
            'status'   => ['nullable', Rule::in(['ACTIVE', 'INACTIVE'])],
            'farm'     => ['nullable', Rule::in(['none'])],      // "none" = farmers still waiting for a farm
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = User::query()
            ->leftJoin('farms', 'farms.farm_id', '=', 'users.farm_id')
            ->select('users.user_id', 'users.full_name', 'users.email', 'users.username', 'users.role',
                     'users.account_status', 'users.farm_id', 'users.last_login_at', 'users.created_at',
                     'farms.farm_name');

        if (! empty($filters['search'])) {
            $like = '%' . addcslashes($filters['search'], '%_\\') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('users.full_name', 'like', $like)
                  ->orWhere('users.email', 'like', $like)
                  ->orWhere('users.username', 'like', $like)
                  ->orWhere('farms.farm_name', 'like', $like);
            });
        }
        if (! empty($filters['role']))   { $query->where('users.role', $filters['role']); }
        if (! empty($filters['status'])) { $query->where('users.account_status', $filters['status']); }
        if (($filters['farm'] ?? null) === 'none') {
            $query->where('users.role', 'FARMER')->whereNull('users.farm_id');
        }

        return response()->json(
            $query->orderBy('users.user_id')
                ->paginate($filters['per_page'] ?? 15)
                ->through(fn (User $u) => $this->row($u))
        );
    }

    /** One user, with full farm details (admin-only data) (01_04_05). */
    public function show(int $id): JsonResponse
    {
        return response()->json(['user' => $this->detail(User::findOrFail($id))]);
    }

    /** Create a farmer account (01_04_04). The farm is an existing one OR a brand-new one with all five details. */
    public function store(Request $request): JsonResponse
    {
        $rules = [
            'full_name' => ['required', 'string', 'max:150'],
            'email'     => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
            'username'  => ['required', 'string', 'min:3', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/', 'unique:users,username'],
            'password'  => ['required', 'confirmed', Password::min(8)->letters()->mixedCase()->numbers()],
        ];

        $useExistingFarm = $request->filled('farm_id');
        if ($useExistingFarm) {
            $rules['farm_id'] = ['required', 'integer', 'exists:farms,farm_id'];
        } else {
            $rules['farm'] = ['required', 'array'];
            $rules += FarmRules::fields($request, 'farm.');
        }

        $data = $request->validate($rules, FarmRules::MESSAGES);

        $user = DB::transaction(function () use ($request, $data, $useExistingFarm) {
            if ($useExistingFarm) {
                $farmId = (int) $data['farm_id'];
            } else {
                $farm = new Farm();
                $farm->fill(Arr::only($data['farm'], (new Farm())->getFillable()));
                $farm->created_by = $request->user()->user_id;
                $farm->save();
                $farmId = $farm->farm_id;
            }

            $user = new User();
            $user->full_name      = $data['full_name'];
            $user->email          = $data['email'];
            $user->username       = $data['username'];
            $user->password_hash  = Hash::make($data['password']);
            $user->role           = 'FARMER';
            $user->account_status = 'ACTIVE';
            $user->farm_id        = $farmId;
            $user->save();

            return $user;
        });

        Audit::log($request, 'CREATE_USER', 'users', $user->user_id, [
            'username' => $user->username, 'farm_id' => $user->farm_id, 'new_farm' => ! $useExistingFarm,
        ]);

        return response()->json(['user' => $this->detail($user->fresh())], 201);
    }

    /** Update a farmer's details, assign/change their farm, or reset their password (01_04_06). */
    public function update(Request $request, int $id): JsonResponse
    {
        $target = $this->farmerOrFail($id);

        $data = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:150'],
            'email'     => ['sometimes', 'required', 'email:rfc', 'max:255', Rule::unique('users', 'email')->ignore($target->user_id, 'user_id')],
            'username'  => ['sometimes', 'required', 'string', 'min:3', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/', Rule::unique('users', 'username')->ignore($target->user_id, 'user_id')],
            'farm_id'   => ['sometimes', 'required', 'integer', 'exists:farms,farm_id'],
            'password'  => ['sometimes', 'required', 'confirmed', Password::min(8)->letters()->mixedCase()->numbers()],
        ]);

        $oldFarmId = $target->farm_id;
        $target->fill(Arr::only($data, ['full_name', 'email', 'username']));
        if (isset($data['farm_id'])) {
            $target->farm_id = (int) $data['farm_id'];
        }
        $passwordReset = isset($data['password']);
        if ($passwordReset) {
            $target->password_hash = Hash::make($data['password']);
        }

        // Record what changed (never the password itself).
        $changes = [];
        foreach (['full_name', 'email', 'username', 'farm_id'] as $field) {
            if ($target->isDirty($field)) {
                $changes[$field] = [$target->getOriginal($field), $target->{$field}];
            }
        }

        $target->save();

        if ($changes || $passwordReset) {
            Audit::log($request, 'UPDATE_USER', 'users', $target->user_id, ['changed' => $changes, 'password_reset' => $passwordReset]);
        }

        // Tell the farmer when a farm is assigned or changed.
        if (isset($changes['farm_id'])) {
            $farm = Farm::find($target->farm_id);
            DB::table('notifications')->insert([
                'user_id'      => $target->user_id,
                'category'     => 'SYSTEM',
                'title'        => $oldFarmId === null ? 'Farm assigned' : 'Farm changed',
                'message'      => 'Your account is now linked to ' . $farm->farm_name . '.',
                'related_type' => 'FARM',
                'related_id'   => $farm->farm_id,
            ]);
        }

        return response()->json(['user' => $this->detail($target->fresh())]);
    }

    /** Deactivate (01_04_07, 01_04_09). The person is signed out on their very next request. */
    public function deactivate(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'INACTIVE', 'DEACTIVATE_USER');
    }

    public function activate(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'ACTIVE', 'ACTIVATE_USER');
    }

    private function setStatus(Request $request, int $id, string $status, string $auditAction): JsonResponse
    {
        $target = $this->farmerOrFail($id);

        if ($target->account_status !== $status) {
            $target->account_status = $status;
            $target->save();
            Audit::log($request, $auditAction, 'users', $target->user_id, ['username' => $target->username]);
        }

        return response()->json(['user' => $this->detail($target->fresh())]);
    }

    /** Administrator accounts are managed outside this page, so an admin can never lock themselves or others out here. */
    private function farmerOrFail(int $id): User
    {
        $user = User::findOrFail($id);
        abort_if($user->role !== 'FARMER', 403, 'Administrator accounts cannot be changed on this page.');
        return $user;
    }

    private function row(User $u): array
    {
        return [
            'user_id'        => $u->user_id,
            'full_name'      => $u->full_name,
            'email'          => $u->email,
            'username'       => $u->username,
            'role'           => $u->role,
            'account_status' => $u->account_status,
            'farm_id'        => $u->farm_id,
            'farm_name'      => $u->farm_name,
            'last_login_at'  => $u->last_login_at,
            'created_at'     => $u->created_at,
        ];
    }

    private function detail(User $u): array
    {
        $farm = $u->farm_id ? Farm::find($u->farm_id) : null;

        return [
            'user_id'        => $u->user_id,
            'full_name'      => $u->full_name,
            'email'          => $u->email,
            'username'       => $u->username,
            'role'           => $u->role,
            'account_status' => $u->account_status,
            'farm_id'        => $u->farm_id,
            'farm'           => $farm?->only(['farm_id', 'farm_name', 'address', 'owner_name', 'owner_contact_number', 'owner_id_number']),
            'last_login_at'  => $u->last_login_at,
            'created_at'     => $u->created_at,
            'updated_at'     => $u->updated_at,
        ];
    }
}
