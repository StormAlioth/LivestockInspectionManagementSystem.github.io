<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * The notification bell and the Notification page (sketch 5.7).
 *
 * PRIVACY: every query is limited to the logged-in user's own notifications. Asking for someone else's gives a 404,
 * so nobody can read, or even detect, another person's notifications.
 */
class NotificationController extends Controller
{
    /** Same list as the tabs on the page: Inspection, Vaccination, Disease Alert, Vet, System. */
    private const CATEGORIES = ['INSPECTION', 'VACCINATION', 'DISEASE_ALERT', 'VET', 'SYSTEM'];

    /** The list, newest first. ?category=VET for a tab, ?unread=1 for unread only. */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'category' => ['nullable', Rule::in(self::CATEGORIES)],
            'unread'   => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $query = DB::table('notifications')->where('user_id', $request->user()->user_id);
        if (! empty($f['category'])) { $query->where('category', $f['category']); }
        if ($request->boolean('unread')) { $query->where('is_read', 0); }

        return response()->json(
            $query->orderByDesc('created_at')->orderByDesc('notification_id')
                ->paginate($f['per_page'] ?? 15)
                ->through(fn ($n) => $this->row($n))
        );
    }

    /** Numbers for the bell badge and the dots on the tabs. */
    public function unreadCount(Request $request): JsonResponse
    {
        $counts = DB::table('notifications')
            ->where('user_id', $request->user()->user_id)->where('is_read', 0)
            ->select('category', DB::raw('COUNT(*) AS n'))->groupBy('category')
            ->pluck('n', 'category');

        $byCategory = [];
        foreach (self::CATEGORIES as $category) {
            $byCategory[$category] = (int) ($counts[$category] ?? 0);
        }

        return response()->json(['total' => array_sum($byCategory), 'by_category' => $byCategory]);
    }

    /** Mark one as read (idempotent: reading it twice changes nothing the second time). */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $own = DB::table('notifications')->where('notification_id', $id)->where('user_id', $request->user()->user_id);
        $notification = (clone $own)->first();
        abort_if(! $notification, 404, 'Notification not found.');

        if (! $notification->is_read) {
            (clone $own)->update(['is_read' => 1, 'read_at' => now()]);
        }

        return response()->json(['notification' => $this->row((clone $own)->first())]);
    }

    /** "Mark all as read", for everything or just one tab (?category=...). Only the caller's own notifications. */
    public function markAllRead(Request $request): JsonResponse
    {
        $f = $request->validate(['category' => ['nullable', Rule::in(self::CATEGORIES)]]);

        $updated = DB::table('notifications')
            ->where('user_id', $request->user()->user_id)->where('is_read', 0)
            ->when($f['category'] ?? null, fn ($q, $category) => $q->where('category', $category))
            ->update(['is_read' => 1, 'read_at' => now()]);

        return response()->json(['updated' => $updated]);
    }

    private function row(object $n): array
    {
        return [
            'notification_id' => $n->notification_id,
            'category'        => $n->category,
            'title'           => $n->title,
            'message'         => $n->message,
            'related_type'    => $n->related_type,     // LIVESTOCK, DISEASE_CASE, APPOINTMENT, USER, FARM or null
            'related_id'      => $n->related_id,
            'is_read'         => (bool) $n->is_read,
            'created_at'      => $n->created_at,
            'read_at'         => $n->read_at,
        ];
    }
}
