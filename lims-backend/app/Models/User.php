<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

/**
 * Maps Laravel's login system onto the LIMS `users` table.
 *
 * Differences from Laravel's defaults:
 *  - primary key is `user_id` (not `id`)
 *  - the password column is `password_hash` (not `password`)
 *  - there is no `remember_token` column
 *  - `role`, `account_status` and `farm_id` are changed by admins only,
 *    so they are NOT mass-assignable (a farmer can never promote themselves).
 */
class User extends Authenticatable
{
    protected $table = 'users';

    protected $primaryKey = 'user_id';

    protected $fillable = ['full_name', 'email', 'username', 'password_hash'];

    protected $hidden = ['password_hash'];

    protected function casts(): array
    {
        return ['last_login_at' => 'datetime'];
    }

    public function getAuthPassword(): string
    {
        return $this->password_hash;
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    // The table has no remember_token column, so "remember me" is switched off.
    public function getRememberToken(): ?string
    {
        return null;
    }

    public function setRememberToken($value): void
    {
        // intentionally empty
    }

    public function getRememberTokenName(): string
    {
        return '';
    }

    public function isAdmin(): bool
    {
        return $this->role === 'ADMIN';
    }

    public function isActive(): bool
    {
        return $this->account_status === 'ACTIVE';
    }
}
