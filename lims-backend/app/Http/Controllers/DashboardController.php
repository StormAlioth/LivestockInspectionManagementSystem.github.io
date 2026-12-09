<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Main dashboard (sketch 5.3): livestock counts, the Sick / Vaccination / Vet Visit cards and Recent Alerts.
 *
 * ACCESS: a farmer's numbers always come from their own farm. An admin sees every farm, or one farm via ?farm_id=.
 * A farmer who sends ?farm_id= for another farm is simply ignored (they still get their own farm).
 *
 * The numbers are worked out the same way as on the pages they link to, so the dashboard can never disagree with them:
 *   "needs attention" = the Attention card of Inspection Records;  vaccinations = the Due Soon + Overdue cards;
 *   vet visits = pending/approved appointments that have not passed yet.
 */
class DashboardController extends Controller
{
    private const ATTENTION = ['SICK', 'UNDER_TREATMENT', 'QUARANTINED'];
    private const ALERT_LABELS = ['SICK' => 'Sick', 'UNDER_TREATMENT' => 'Under treatment', 'QUARANTINED' => 'Quarantined'];
    private const MAX_ALERTS = 6;

    public function index(Request $request): JsonResponse
    {
        $f     = $request->validate(['farm_id' => ['nullable', 'integer']]);
        $user  = $request->user();
        $admin = $user->role === 'ADMIN';
        $today = Carbon::today()->toDateString();

        // Limits any query to the farm(s) this user may see.
        $scope = function ($query, string $column) use ($user, $admin, $f) {
            if (! $admin) {
                $query->where($column, $user->farm_id ?? 0);          // no farm yet => nothing
            } elseif (! empty($f['farm_id'])) {
                $query->where($column, $f['farm_id']);
            }
            return $query;
        };
        $animals = fn () => $scope(DB::table('livestock as l')->whereNull('l.deleted_at'), 'l.farm_id');

        // ---- livestock by species (chickens are counted as BIRDS; "records" = batches) ----
        $bySpecies = $animals()->select('l.species', DB::raw('SUM(l.quantity) AS animals'), DB::raw('COUNT(*) AS records'))
            ->groupBy('l.species')->get()->keyBy('species');
        $livestock = [];
        foreach (['GOAT', 'CHICKEN', 'COW'] as $species) {
            $livestock[$species] = [
                'animals' => (int) ($bySpecies[$species]->animals ?? 0),
                'records' => (int) ($bySpecies[$species]->records ?? 0),
            ];
        }
        $livestock['total_animals'] = array_sum(array_column($livestock, 'animals'));

        // ---- "Sick" card: animals that need attention ----
        $byStatus = $animals()->whereIn('l.health_status', self::ATTENTION)
            ->select('l.health_status', DB::raw('COUNT(*) AS n'))->groupBy('l.health_status')->pluck('n', 'health_status');
        $health = ['by_status' => []];
        foreach (self::ATTENTION as $status) {
            $health['by_status'][$status] = (int) ($byStatus[$status] ?? 0);
        }
        $health['attention'] = array_sum($health['by_status']);

        // ---- "Vaccination" card: boosters due soon or overdue ----
        $boosters = $scope(DB::table('v_vaccination_status as s')->join('livestock as l', 'l.livestock_id', '=', 's.livestock_id'), 'l.farm_id')
            ->selectRaw("COALESCE(SUM(s.status = 'DUE_SOON'), 0) AS due_soon, COALESCE(SUM(s.status = 'OVERDUE'), 0) AS overdue")->first();
        $vaccination = [
            'due_soon'     => (int) $boosters->due_soon,
            'overdue'      => (int) $boosters->overdue,
            'needs_action' => (int) $boosters->due_soon + (int) $boosters->overdue,
        ];

        // ---- "Vet Visit" card: appointments still to come ----
        $appointments = fn () => $scope(DB::table('vaccination_appointments as a')
            ->join('livestock as l', 'l.livestock_id', '=', 'a.livestock_id')->whereNull('l.deleted_at'), 'l.farm_id');
        $appointmentCounts = [
            'upcoming'          => $appointments()->whereIn('a.status', ['PENDING', 'APPROVED'])->where('a.appointment_date', '>=', $today)->count(),
            'awaiting_decision' => $appointments()->where('a.status', 'PENDING')->where('a.appointment_date', '>=', $today)->count(),
        ];

        // ---- Recent Alerts: sick animals, overdue boosters, overdue appointments; newest first ----
        $alerts = [];

        $sick = $animals()->whereIn('l.health_status', self::ATTENTION)
            ->select('l.livestock_id', 'l.tag_code', 'l.name', 'l.health_status', 'l.updated_at')
            ->selectSub(DB::table('health_status_history as h')->selectRaw('MAX(h.changed_at)')->whereColumn('h.livestock_id', 'l.livestock_id'), 'changed_at')
            ->limit(self::MAX_ALERTS * 2)->get();
        foreach ($sick as $r) {
            $alerts[] = ['type' => 'HEALTH', 'label' => self::ALERT_LABELS[$r->health_status], 'livestock_id' => $r->livestock_id,
                         'tag_code' => $r->tag_code, 'animal_name' => $r->name, 'at' => $r->changed_at ?? $r->updated_at];
        }

        $overdueBoosters = $scope(DB::table('v_vaccination_status as s')
            ->join('livestock as l', 'l.livestock_id', '=', 's.livestock_id')
            ->join('vaccine_types as v', 'v.vaccine_type_id', '=', 's.vaccine_type_id')->where('s.status', 'OVERDUE'), 'l.farm_id')
            ->select('l.livestock_id', 'l.tag_code', 'l.name', 'v.name as vaccine', 's.booster_due_date')
            ->orderByDesc('s.booster_due_date')->limit(self::MAX_ALERTS)->get();
        foreach ($overdueBoosters as $r) {
            $alerts[] = ['type' => 'VACCINATION', 'label' => 'Booster overdue: ' . $r->vaccine, 'livestock_id' => $r->livestock_id,
                         'tag_code' => $r->tag_code, 'animal_name' => $r->name, 'at' => $r->booster_due_date . ' 00:00:00'];
        }

        $overdueAppointments = $appointments()->join('vaccine_types as v', 'v.vaccine_type_id', '=', 'a.vaccine_type_id')
            ->whereIn('a.status', ['PENDING', 'APPROVED'])->where('a.appointment_date', '<', $today)
            ->select('l.livestock_id', 'l.tag_code', 'l.name', 'v.name as vaccine', 'a.appointment_date')
            ->orderByDesc('a.appointment_date')->limit(self::MAX_ALERTS)->get();
        foreach ($overdueAppointments as $r) {
            $alerts[] = ['type' => 'VET', 'label' => 'Appointment overdue: ' . $r->vaccine, 'livestock_id' => $r->livestock_id,
                         'tag_code' => $r->tag_code, 'animal_name' => $r->name, 'at' => $r->appointment_date . ' 00:00:00'];
        }

        usort($alerts, fn ($a, $b) => strcmp((string) $b['at'], (string) $a['at']));      // newest first

        return response()->json([
            'livestock'    => $livestock,
            'health'       => $health,
            'vaccination'  => $vaccination,
            'appointments' => $appointmentCounts,
            'alerts'       => array_slice($alerts, 0, self::MAX_ALERTS),
            // Admin-only to-do counts (farmers get null)
            'admin'        => $admin ? [
                'farmers_waiting' => DB::table('users')->where('role', 'FARMER')->where('account_status', 'ACTIVE')->whereNull('farm_id')->count(),
            ] : null,
        ]);
    }
}
