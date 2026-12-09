<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/** Creates rows for the notification bell (category matches the tabs on the Notification page). */
class Notify
{
    /** Every active admin, optionally leaving out one user (the person who just did the action). */
    public static function adminIds(?int $exceptUserId = null): array
    {
        return DB::table('users')
            ->where('role', 'ADMIN')->where('account_status', 'ACTIVE')
            ->when($exceptUserId, fn ($q) => $q->where('user_id', '<>', $exceptUserId))
            ->pluck('user_id')->all();
    }

    public static function users(array $userIds, string $category, string $title, string $message, ?string $relatedType = null, ?int $relatedId = null): void
    {
        $rows = array_map(fn ($id) => [
            'user_id'      => $id,
            'category'     => $category,
            'title'        => $title,
            'message'      => $message,
            'related_type' => $relatedType,
            'related_id'   => $relatedId,
        ], array_values(array_unique($userIds)));

        if ($rows) {
            DB::table('notifications')->insert($rows);
        }
    }
}
