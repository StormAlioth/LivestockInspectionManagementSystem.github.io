<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Writes one row to audit_logs. A logging problem must never block the real action. */
class Audit
{
    public static function log(Request $request, string $action, ?string $entityType = null, ?int $entityId = null, ?array $details = null): void
    {
        try {
            DB::table('audit_logs')->insert([
                'user_id'     => $request->user()?->user_id,
                'action'      => $action,
                'entity_type' => $entityType,
                'entity_id'   => $entityId,
                'details'     => $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
                'ip_address'  => $request->ip(),
            ]);
        } catch (Throwable $e) {
            report($e);
        }
    }
}
