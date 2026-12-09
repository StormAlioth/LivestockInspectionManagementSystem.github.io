<?php

namespace App\Http\Controllers;

use App\Models\FarmLocation;
use App\Models\Livestock;
use App\Models\WeightRecord;
use App\Support\Audit;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Livestock records (LIMS_02).
 *
 * ACCESS RULE (LIMS_01_03_02 / 01_03_04): a FARMER only ever sees and changes animals of their own farm;
 * an ADMIN sees every farm. Every query below goes through baseQuery() or findScoped(), which apply that rule.
 * A farmer asking for another farm's animal gets 404 (not 403), so they cannot even tell it exists.
 */
class LivestockController extends Controller
{
    private const SPECIES   = ['COW', 'GOAT', 'CHICKEN'];
    private const STATUSES  = ['HEALTHY', 'UNDER_OBSERVATION', 'SICK', 'UNDER_TREATMENT', 'QUARANTINED'];
    private const LOC_TYPES = ['BARN', 'PASTURE', 'COOP', 'OTHER'];

    // ------------------------------------------------------------------ list, view

    /** Livestock Management table with search and filters (02_01). */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'search'      => ['nullable', 'string', 'max:100'],
            'species'     => ['nullable', Rule::in(self::SPECIES)],
            'status'      => ['nullable', Rule::in(self::STATUSES)],
            'location_id' => ['nullable', 'integer'],
            'farm_id'     => ['nullable', 'integer'],      // admins only; ignored for farmers
            'per_page'    => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $this->baseQuery($request);

        if (! empty($f['search'])) {
            $like = '%' . addcslashes($f['search'], '%_\\') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('l.tag_code', 'like', $like)
                  ->orWhere('l.name', 'like', $like)
                  ->orWhere('l.breed', 'like', $like);
            });
        }
        if (! empty($f['species']))     { $query->where('l.species', $f['species']); }
        if (! empty($f['status']))      { $query->where('l.health_status', $f['status']); }
        if (! empty($f['location_id'])) { $query->where('l.location_id', $f['location_id']); }
        if (! empty($f['farm_id']) && $request->user()->role === 'ADMIN') { $query->where('l.farm_id', $f['farm_id']); }

        return response()->json(
            $query->orderBy('l.species')->orderBy('l.tag_code')
                ->paginate($f['per_page'] ?? 15)
                ->through(fn ($r) => $this->row($r))
        );
    }

    /** Livestock profile (02_05_01, 02_05_02). */
    public function show(Request $request, int $id): JsonResponse
    {
        $row = $this->baseQuery($request)->where('l.livestock_id', $id)->first();
        abort_if(! $row, 404, 'Livestock record not found.');

        $extra = DB::table('livestock as a')
            ->leftJoin('users as u', 'u.user_id', '=', 'a.created_by')
            ->where('a.livestock_id', $id)
            ->first(['a.birth_date_is_estimated', 'a.created_at', 'a.updated_at', 'u.full_name as created_by_name']);

        return response()->json(['livestock' => $this->row($row) + [
            'birth_date_is_estimated' => (bool) $extra->birth_date_is_estimated,
            'created_by_name'         => $extra->created_by_name,
            'created_at'              => $extra->created_at,
            'updated_at'              => $extra->updated_at,
        ]]);
    }

    // ------------------------------------------------------------------ add

    /** Register new livestock (02_02). The initial weight becomes the first weight record. */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        // Which farm does this animal belong to? A farmer: their own, always. An admin: must choose one.
        $farmId = $user->role === 'ADMIN' ? (int) $request->input('farm_id') : (int) $user->farm_id;
        abort_if($user->role !== 'ADMIN' && ! $farmId, 403, 'No farm has been assigned to your account yet. Please ask the administrator.');

        $species = $request->input('species');

        $rules = [
            'species'           => ['required', Rule::in(self::SPECIES)],
            'tag_code'          => $this->tagRules(null),
            'name'              => ['nullable', 'string', 'max:100'],
            'breed'             => ['required', 'string', 'max:100'],
            'gender'            => [Rule::requiredIf($species !== 'CHICKEN'), 'nullable', Rule::in(['MALE', 'FEMALE'])],
            'quantity'          => [Rule::requiredIf($species === 'CHICKEN'), 'nullable', 'integer', 'min:1', 'max:100000'],
            'age_value'         => ['required', 'integer', 'min:0', 'max:600'],
            'age_unit'          => ['required', Rule::in(['DAYS', 'WEEKS', 'MONTHS', 'YEARS'])],
            'acquisition_date'  => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'initial_weight_kg' => ['required', 'numeric', 'gt:0', 'max:5000'],
        ] + $this->locationRules($farmId);

        if ($user->role === 'ADMIN') {
            $rules['farm_id'] = ['required', 'integer', 'exists:farms,farm_id'];
        }

        $data  = $request->validate($rules, $this->messages());
        $birth = $this->birthDateFrom((int) $data['age_value'], $data['age_unit']);
        $this->assertBirthBeforeAcquisition($birth, $data['acquisition_date']);

        try {
            $animal = DB::transaction(function () use ($request, $data, $farmId, $birth) {
                $animal = new Livestock();
                $animal->fill([
                    'tag_code'                => $data['tag_code'],
                    'name'                    => $data['name'] ?? null,
                    'breed'                   => $data['breed'],
                    'gender'                  => $data['gender'] ?? null,
                    'quantity'                => $data['species'] === 'CHICKEN' ? (int) $data['quantity'] : 1,
                    'birth_date'              => $birth->toDateString(),
                    'birth_date_is_estimated' => true,
                    'acquisition_date'        => $data['acquisition_date'],
                ]);
                $animal->species     = $data['species'];
                $animal->farm_id     = $farmId;
                $animal->location_id = $this->resolveLocation($farmId, $data);
                $animal->created_by  = $request->user()->user_id;
                $animal->save();

                WeightRecord::create([
                    'livestock_id' => $animal->livestock_id,
                    'weight_kg'    => $data['initial_weight_kg'],
                    'measured_on'  => Carbon::today()->toDateString(),
                    'recorded_by'  => $request->user()->user_id,
                    'notes'        => 'Initial weight at registration',
                ]);

                return $animal;
            });
        } catch (QueryException $e) {
            $this->rethrowDuplicateTag($e);
        }

        Audit::log($request, 'CREATE_LIVESTOCK', 'livestock', $animal->livestock_id, ['tag_code' => $animal->tag_code, 'species' => $animal->species]);

        return $this->show($request, $animal->livestock_id)->setStatusCode(201);
    }

    // ------------------------------------------------------------------ edit

    /** Update profile information (02_03). The species can never be changed. */
    public function update(Request $request, int $id): JsonResponse
    {
        $animal  = $this->findScoped($request, $id);
        $species = $animal->species;

        $rules = [
            'tag_code'         => $this->tagRules($animal->livestock_id),
            'name'             => ['nullable', 'string', 'max:100'],
            'breed'            => ['required', 'string', 'max:100'],
            'gender'           => [Rule::requiredIf($species !== 'CHICKEN'), 'nullable', Rule::in(['MALE', 'FEMALE'])],
            'quantity'         => [Rule::requiredIf($species === 'CHICKEN'), 'nullable', 'integer', 'min:1', 'max:100000'],
            'acquisition_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            // Age is only sent when the user changed it, so editing other fields never re-estimates the birth date.
            'age_value'        => ['required_with:age_unit', 'integer', 'min:0', 'max:600'],
            'age_unit'         => ['required_with:age_value', Rule::in(['DAYS', 'WEEKS', 'MONTHS', 'YEARS'])],
        ] + $this->locationRules((int) $animal->farm_id);

        $data = $request->validate($rules, $this->messages());

        $birth = isset($data['age_value'])
            ? $this->birthDateFrom((int) $data['age_value'], $data['age_unit'])
            : Carbon::parse($animal->birth_date);
        $this->assertBirthBeforeAcquisition($birth, $data['acquisition_date']);

        $animal->fill([
            'tag_code'         => $data['tag_code'],
            'name'             => $data['name'] ?? null,
            'breed'            => $data['breed'],
            'gender'           => $data['gender'] ?? null,
            'quantity'         => $species === 'CHICKEN' ? (int) $data['quantity'] : 1,
            'acquisition_date' => $data['acquisition_date'],
        ]);
        if (isset($data['age_value'])) {
            $animal->birth_date              = $birth->toDateString();
            $animal->birth_date_is_estimated = true;
        }
        if ($request->has('location_id') || $request->filled('new_location')) {
            $animal->location_id = $this->resolveLocation((int) $animal->farm_id, $data);
        }

        $changes = [];
        foreach ($animal->getDirty() as $field => $new) {
            $changes[$field] = [$animal->getOriginal($field), $new];
        }

        try {
            DB::transaction(fn () => $animal->save());
        } catch (QueryException $e) {
            $this->rethrowDuplicateTag($e);
        }

        if ($changes) {
            Audit::log($request, 'UPDATE_LIVESTOCK', 'livestock', $animal->livestock_id, ['changed' => $changes]);
        }

        return $this->show($request, $animal->livestock_id);
    }

    // ------------------------------------------------------------------ delete

    /** Delete (02_04). Soft delete: the row and its health history stay, but it disappears from every list. */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScoped($request, $id);
        $animal->delete();

        Audit::log($request, 'DELETE_LIVESTOCK', 'livestock', $animal->livestock_id, ['tag_code' => $animal->tag_code]);

        return response()->json(['message' => 'Livestock record deleted.']);
    }

    // ------------------------------------------------------------------ weights

    /** Weight history, oldest first (02_05_05, 02_05_06). */
    public function weights(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScoped($request, $id);

        $rows = DB::table('weight_records as w')
            ->join('users as u', 'u.user_id', '=', 'w.recorded_by')
            ->where('w.livestock_id', $animal->livestock_id)
            ->orderBy('w.measured_on')->orderBy('w.weight_id')
            ->get(['w.weight_id', 'w.weight_kg', 'w.measured_on', 'w.notes', 'u.full_name as recorded_by']);

        return response()->json(['data' => $rows->map(fn ($w) => [
            'weight_id'   => $w->weight_id,
            'weight_kg'   => (float) $w->weight_kg,
            'measured_on' => $w->measured_on,
            'recorded_by' => $w->recorded_by,
            'notes'       => $w->notes,
        ])->all()]);
    }

    /** Add a weight record (02_05_03, 02_05_04, 02_05_08). */
    public function storeWeight(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScoped($request, $id);

        $data = $request->validate([
            'weight_kg'   => ['required', 'numeric', 'gt:0', 'max:5000'],
            'measured_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:today', 'after_or_equal:' . Carbon::parse($animal->birth_date)->toDateString()],
            'notes'       => ['nullable', 'string', 'max:1000'],
        ], [
            'measured_on.after_or_equal' => 'The weighing date cannot be before the animal was born.',
            'measured_on.before_or_equal' => 'The weighing date cannot be in the future.',
        ]);

        $record = WeightRecord::create([
            'livestock_id' => $animal->livestock_id,
            'weight_kg'    => $data['weight_kg'],
            'measured_on'  => $data['measured_on'],
            'recorded_by'  => $request->user()->user_id,
            'notes'        => $data['notes'] ?? null,
        ]);

        return response()->json(['weight_id' => $record->weight_id], 201);
    }

    // ------------------------------------------------------------------ locations

    /** Barns/pastures/coops of the farm, for the location drop-down (02_02_11). Admins pass ?farm_id=. */
    public function locations(Request $request): JsonResponse
    {
        $user   = $request->user();
        $farmId = $user->role === 'ADMIN' ? (int) $request->query('farm_id') : (int) $user->farm_id;

        if (! $farmId) {
            return response()->json(['data' => []]);
        }

        return response()->json(['data' => FarmLocation::where('farm_id', $farmId)
            ->orderBy('name')->get(['location_id', 'name', 'location_type'])]);
    }

    // ------------------------------------------------------------------ helpers

    /** The livestock list/overview view, already restricted to what this user may see. */
    private function baseQuery(Request $request)
    {
        $user = $request->user();

        $query = DB::table('v_livestock_overview as l')
            ->leftJoin('farm_locations as loc', 'loc.location_id', '=', 'l.location_id')
            ->select('l.*', 'loc.name as location_name');

        if ($user->role !== 'ADMIN') {
            $query->where('l.farm_id', $user->farm_id ?? 0);   // no farm yet => matches nothing
        }

        return $query;
    }

    /** One live animal this user is allowed to touch, or a 404. */
    private function findScoped(Request $request, int $id): Livestock
    {
        $user  = $request->user();
        $query = Livestock::query()->where('livestock_id', $id);

        if ($user->role !== 'ADMIN') {
            $query->where('farm_id', $user->farm_id ?? 0);
        }

        return $query->firstOrFail();
    }

    private function tagRules(?int $ignoreId): array
    {
        return [
            'required', 'string', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/',
            // Among live (not deleted) animals the tag must be unique, ignoring capitals (02_02_13).
            function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId) {
                $query = DB::table('livestock')->whereNull('deleted_at')->where('tag_code', $value);
                if ($ignoreId !== null) {
                    $query->where('livestock_id', '<>', $ignoreId);
                }
                if ($query->exists()) {
                    $fail('This animal ID / batch code is already in use.');
                }
            },
        ];
    }

    private function locationRules(int $farmId): array
    {
        return [
            'location_id'                => ['nullable', 'integer', Rule::exists('farm_locations', 'location_id')->where('farm_id', $farmId)],
            'new_location'               => ['nullable', 'array'],
            'new_location.name'          => ['required_with:new_location', 'string', 'max:100'],
            'new_location.location_type' => ['required_with:new_location', Rule::in(self::LOC_TYPES)],
        ];
    }

    /** Existing location, a brand-new one, or none. */
    private function resolveLocation(int $farmId, array $data): ?int
    {
        if (! empty($data['new_location'])) {
            return FarmLocation::firstOrCreate(
                ['farm_id' => $farmId, 'name' => $data['new_location']['name']],
                ['location_type' => $data['new_location']['location_type']]
            )->location_id;
        }

        return $data['location_id'] ?? null;
    }

    private function birthDateFrom(int $value, string $unit): Carbon
    {
        $today = Carbon::today();

        return match ($unit) {
            'DAYS'   => $today->subDays($value),
            'WEEKS'  => $today->subWeeks($value),
            'MONTHS' => $today->subMonthsNoOverflow($value),
            'YEARS'  => $today->subYears($value),
        };
    }

    private function assertBirthBeforeAcquisition(Carbon $birth, string $acquisitionDate): void
    {
        if ($birth->toDateString() > $acquisitionDate) {
            throw ValidationException::withMessages([
                'acquisition_date' => ['The acquisition date is earlier than the animal\'s estimated birth date. Please check the age and the date.'],
            ]);
        }
    }

    /** A second person registering the same tag at the same instant slips past the validator; the database still stops it. */
    private function rethrowDuplicateTag(QueryException $e): never
    {
        if (str_contains($e->getMessage(), 'ux_livestock_active_tag')) {
            throw ValidationException::withMessages(['tag_code' => ['This animal ID / batch code is already in use.']]);
        }
        throw $e;
    }

    private function messages(): array
    {
        return [
            'tag_code.regex'                  => 'Use only letters, digits, dots, dashes and underscores (no spaces).',
            'gender.required'                 => 'Select the gender.',
            'quantity.required'               => 'Enter the number of birds in the batch.',
            'acquisition_date.before_or_equal' => 'The acquisition date cannot be in the future.',
            'new_location.name.required_with' => 'Enter a name for the new location.',
        ];
    }

    private function row(object $r): array
    {
        return [
            'livestock_id'       => $r->livestock_id,
            'farm_id'            => $r->farm_id,
            'farm_name'          => $r->farm_name,
            'tag_code'           => $r->tag_code,
            'name'               => $r->name,
            'species'            => $r->species,
            'breed'              => $r->breed,
            'gender'             => $r->gender,
            'quantity'           => (int) $r->quantity,
            'birth_date'         => $r->birth_date,
            'acquisition_date'   => $r->acquisition_date,
            'health_status'      => $r->health_status,
            'location_id'        => $r->location_id,
            'location_name'      => $r->location_name,
            'latest_weight_kg'   => $r->latest_weight_kg !== null ? (float) $r->latest_weight_kg : null,
            'latest_weight_date' => $r->latest_weight_date,
            'last_inspected_at'  => $r->last_inspected_at,
        ];
    }
}
