<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ScopesToFarm;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Health Management > Inspection Records (LIMS_03_01). */
class InspectionController extends Controller
{
    use ScopesToFarm;

    private const SPECIES  = ['COW', 'GOAT', 'CHICKEN'];
    private const STATUSES = ['HEALTHY', 'UNDER_OBSERVATION', 'SICK', 'UNDER_TREATMENT', 'QUARANTINED'];
    /** "Attention" on the summary cards = needs action now (LIMS_03_01_03). */
    private const ATTENTION = ['SICK', 'UNDER_TREATMENT', 'QUARANTINED'];

    private const LABELS = [
        'HEALTHY' => 'Healthy', 'UNDER_OBSERVATION' => 'Under observation', 'SICK' => 'Sick',
        'UNDER_TREATMENT' => 'Under treatment', 'QUARANTINED' => 'Quarantined',
    ];

    /** The four summary cards. Counts animal records (a chicken batch counts once). Recomputed on every call, so they never go stale (03_01_05). */
    public function summary(Request $request): JsonResponse
    {
        $f = $request->validate([
            'species' => ['nullable', Rule::in(self::SPECIES)],
            'farm_id' => ['nullable', 'integer'],      // admins only
        ]);

        $query = $this->overviewQuery($request);
        if (! empty($f['species'])) { $query->where('l.species', $f['species']); }
        if (! empty($f['farm_id']) && $request->user()->role === 'ADMIN') { $query->where('l.farm_id', $f['farm_id']); }

        $attention = "'" . implode("','", self::ATTENTION) . "'";
        $row = $query->selectRaw("
            COUNT(*) AS total,
            COALESCE(SUM(l.health_status = 'HEALTHY'), 0) AS healthy,
            COALESCE(SUM(l.health_status = 'UNDER_OBSERVATION'), 0) AS under_observation,
            COALESCE(SUM(l.health_status IN ($attention)), 0) AS attention
        ")->first();

        return response()->json(['summary' => [
            'total'             => (int) $row->total,
            'healthy'           => (int) $row->healthy,
            'under_observation' => (int) $row->under_observation,
            'attention'         => (int) $row->attention,
        ]]);
    }

    /**
     * The Inspection Records table: one row per animal with its health status and last inspection.
     * Filters: search, species, status and a date range on the LAST INSPECTION date (03_01_04).
     * Never-inspected animals come first, then the longest-waiting ones.
     */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'search'    => ['nullable', 'string', 'max:100'],
            'species'   => ['nullable', Rule::in(self::SPECIES)],
            'status'    => ['nullable', Rule::in(self::STATUSES)],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to'   => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'farm_id'   => ['nullable', 'integer'],
            'per_page'  => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $this->overviewQuery($request)->select('l.*', 'loc.name as location_name');

        if (! empty($f['search'])) {
            $like = '%' . addcslashes($f['search'], '%_\\') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('l.tag_code', 'like', $like)->orWhere('l.name', 'like', $like)->orWhere('l.breed', 'like', $like);
            });
        }
        if (! empty($f['species'])) { $query->where('l.species', $f['species']); }
        if (! empty($f['status']))  { $query->where('l.health_status', $f['status']); }
        if (! empty($f['date_from'])) { $query->whereRaw('DATE(l.last_inspected_at) >= ?', [$f['date_from']]); }
        if (! empty($f['date_to']))   { $query->whereRaw('DATE(l.last_inspected_at) <= ?', [$f['date_to']]); }
        if (! empty($f['farm_id']) && $request->user()->role === 'ADMIN') { $query->where('l.farm_id', $f['farm_id']); }

        return response()->json(
            $query->orderByRaw('l.last_inspected_at IS NULL DESC')
                ->orderBy('l.last_inspected_at')->orderBy('l.tag_code')
                ->paginate($f['per_page'] ?? 15)
                ->through(fn ($r) => $this->animalRow($r))
        );
    }

    /** Inspection history of one animal, newest first (the "full health record"). */
    public function history(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);

        $rows = DB::table('health_inspections as h')
            ->join('users as u', 'u.user_id', '=', 'h.inspected_by')
            ->where('h.livestock_id', $animal->livestock_id)
            ->orderByDesc('h.inspected_at')->orderByDesc('h.inspection_id')
            ->get(['h.inspection_id', 'h.inspected_at', 'h.method', 'h.health_status', 'h.notes', 'u.full_name as inspected_by']);

        return response()->json(['data' => $rows]);
    }

    /**
     * Record an inspection. The status found becomes the animal's current health status, and every change is
     * written to health_status_history. Moving into an "attention" state alerts the farm's people and the admins.
     */
    public function store(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);

        $data = $request->validate([
            'health_status' => ['required', Rule::in(self::STATUSES)],
            'notes'         => ['nullable', 'string', 'max:2000'],
            'method'        => ['nullable', Rule::in(['MANUAL', 'QR_SCAN'])],
        ]);

        $userId = $request->user()->user_id;
        $old    = $animal->health_status;
        $new    = $data['health_status'];

        $inspectionId = DB::transaction(function () use ($animal, $data, $userId, $old, $new) {
            $inspectionId = DB::table('health_inspections')->insertGetId([
                'livestock_id'  => $animal->livestock_id,
                'inspected_by'  => $userId,
                'inspected_at'  => now(),
                'method'        => $data['method'] ?? 'MANUAL',
                'health_status' => $new,
                'notes'         => $data['notes'] ?? null,
            ]);

            if ($old !== $new) {
                $animal->health_status = $new;
                $animal->save();

                DB::table('health_status_history')->insert([
                    'livestock_id'  => $animal->livestock_id,
                    'old_status'    => $old,
                    'new_status'    => $new,
                    'change_source' => 'INSPECTION',
                    'source_id'     => $inspectionId,
                    'changed_by'    => $userId,
                    'changed_at'    => now(),
                ]);
            }

            return $inspectionId;
        });

        if ($old !== $new && in_array($new, self::ATTENTION, true)) {
            $this->alertAboutAttention($animal, $new, $userId);
        }

        $row = $this->overviewQuery($request)->select('l.*', 'loc.name as location_name')
            ->where('l.livestock_id', $animal->livestock_id)->first();

        return response()->json(['inspection_id' => $inspectionId, 'livestock' => $this->animalRow($row)], 201);
    }

    /** Notify every active admin and every active farmer of the animal's farm (except the person who recorded it). */
    private function alertAboutAttention($animal, string $status, int $actorId): void
    {
        $recipients = DB::table('users')
            ->where('account_status', 'ACTIVE')
            ->where('user_id', '<>', $actorId)
            ->where(function ($q) use ($animal) {
                $q->where('role', 'ADMIN')
                  ->orWhere(fn ($q2) => $q2->where('role', 'FARMER')->where('farm_id', $animal->farm_id));
            })
            ->pluck('user_id');

        $rows = $recipients->map(fn ($uid) => [
            'user_id'      => $uid,
            'category'     => 'DISEASE_ALERT',
            'title'        => 'Health alert: ' . $animal->tag_code,
            'message'      => $animal->tag_code . ' is now marked ' . strtolower(self::LABELS[$status]) . '.',
            'related_type' => 'LIVESTOCK',
            'related_id'   => $animal->livestock_id,
        ])->all();

        if ($rows) {
            DB::table('notifications')->insert($rows);
        }
    }
}
