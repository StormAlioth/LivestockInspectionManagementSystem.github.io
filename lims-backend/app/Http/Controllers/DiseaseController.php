<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ScopesToFarm;
use App\Models\Livestock;
use App\Support\Audit;
use App\Support\HealthStatusRules;
use App\Support\Notify;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Health Management > Disease Records (LIMS_03_03).
 *
 * ACCESS: farmers only reach cases of animals on their own farm; admins reach every farm. Anything outside your reach is a 404.
 * PHOTOS: PNG/JPG only, checked by looking at the file's real content (not its name), max 5 MB each. They are kept in
 *         storage/app/private (NOT in a public folder) under random names, and are only served to logged-in users who may see the case.
 * HEALTH STATUS (03_03_10): creating, editing or deleting a case re-works the animal's health status; see HealthStatusRules.
 */
class DiseaseController extends Controller
{
    use ScopesToFarm;

    private const SPECIES    = ['COW', 'GOAT', 'CHICKEN'];
    private const STATUSES   = ['WARNING', 'UNDER_TREATMENT', 'RECOVERED'];
    private const SEVERITIES = ['MILD', 'MODERATE', 'SEVERE'];
    private const MAX_PHOTOS_PER_CASE = 10;
    private const DISK = 'local';

    private const STATUS_WORDS = ['WARNING' => 'warning', 'UNDER_TREATMENT' => 'under treatment', 'RECOVERED' => 'recovered'];

    // ------------------------------------------------------------------ read

    /** The three cards (03_03_01). */
    public function summary(Request $request): JsonResponse
    {
        $f = $request->validate(['species' => ['nullable', Rule::in(self::SPECIES)], 'farm_id' => ['nullable', 'integer']]);

        $query = $this->baseCases($request, $f['farm_id'] ?? null);
        if (! empty($f['species'])) { $query->where('l.species', $f['species']); }

        $row = $query->selectRaw("
            COALESCE(SUM(c.status = 'WARNING'), 0)         AS warning,
            COALESCE(SUM(c.status = 'UNDER_TREATMENT'), 0) AS under_treatment,
            COALESCE(SUM(c.status = 'RECOVERED'), 0)       AS recovered
        ")->first();

        return response()->json(['summary' => [
            'warning'         => (int) $row->warning,
            'under_treatment' => (int) $row->under_treatment,
            'recovered'       => (int) $row->recovered,
        ]]);
    }

    /** The "Disease Cases" table with search and filters by species, severity and status (03_03_02, 03_03_12). */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status'    => ['nullable', Rule::in(self::STATUSES)],
            'severity'  => ['nullable', Rule::in(self::SEVERITIES)],
            'species'   => ['nullable', Rule::in(self::SPECIES)],
            'search'    => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to'   => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'farm_id'   => ['nullable', 'integer'],
            'per_page'  => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $this->caseQuery($request, $f['farm_id'] ?? null);

        if (! empty($f['status']))   { $query->where('c.status', $f['status']); }
        if (! empty($f['severity'])) { $query->where('c.severity', $f['severity']); }
        if (! empty($f['species']))  { $query->where('l.species', $f['species']); }
        if (! empty($f['date_from'])) { $query->where('c.reported_on', '>=', $f['date_from']); }
        if (! empty($f['date_to']))   { $query->where('c.reported_on', '<=', $f['date_to']); }
        if (! empty($f['search'])) {
            $like = '%' . addcslashes($f['search'], '%_\\') . '%';
            $query->where(fn ($q) => $q->where('l.tag_code', 'like', $like)->orWhere('l.name', 'like', $like)->orWhere('c.disease_name', 'like', $like));
        }

        return response()->json(
            $query->orderByRaw("FIELD(c.status, 'WARNING', 'UNDER_TREATMENT', 'RECOVERED')")   // open cases first
                ->orderByDesc('c.reported_on')->orderByDesc('c.case_id')
                ->paginate($f['per_page'] ?? 10)->through(fn ($r) => $this->caseRow($r))
        );
    }

    /** One case with its photos. */
    public function show(Request $request, int $id): JsonResponse
    {
        $case = $this->caseRow($this->findCase($request, $id));
        $case['attachments'] = DB::table('disease_case_attachments')->where('case_id', $id)->orderBy('attachment_id')
            ->get(['attachment_id', 'original_filename', 'mime_type', 'file_size_bytes', 'uploaded_at']);

        return response()->json(['case' => $case]);
    }

    /** Case history of one animal (animal profile). */
    public function animalCases(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);

        $rows = $this->caseQuery($request, null)->where('c.livestock_id', $animal->livestock_id)
            ->orderByDesc('c.reported_on')->orderByDesc('c.case_id')->get();

        return response()->json(['data' => $rows->map(fn ($r) => $this->caseRow($r))->all()]);
    }

    // ------------------------------------------------------------------ write

    /** "Report New Disease Case" (03_03_03 to 03_03_08). All fields are required except the photos. */
    public function store(Request $request): JsonResponse
    {
        $data   = $request->validate(['livestock_id' => ['required', 'integer']] + $this->caseRules() + $this->photoRules(self::MAX_PHOTOS_PER_CASE), $this->messages());
        $animal = $this->findScopedAnimal($request, (int) $data['livestock_id']);
        $user   = $request->user();

        $this->assertDates($animal, $data);
        $recoveredOn = $this->recoveredOn($data);

        $stored = [];
        try {
            $caseId = DB::transaction(function () use ($request, $data, $animal, $user, $recoveredOn, &$stored) {
                $caseId = DB::table('disease_cases')->insertGetId([
                    'livestock_id'     => $animal->livestock_id,
                    'reported_by'      => $user->user_id,
                    'disease_name'     => $data['disease_name'],
                    'reported_on'      => $data['reported_on'],
                    'severity'         => $data['severity'],
                    'treatment_method' => $data['treatment_method'],
                    'status'           => $data['status'],
                    'recovered_on'     => $recoveredOn,
                    'notes'            => $data['notes'] ?? null,
                    'created_at'       => now(),
                    'updated_at'       => now(),
                ]);

                foreach ($request->file('attachments', []) as $file) {
                    $this->storePhoto($user->user_id, $caseId, $file, $stored);
                }

                $this->syncHealth($animal, $user->user_id, $caseId);
                return $caseId;
            });
        } catch (Throwable $e) {
            $this->deleteFiles($stored);          // nothing is saved, so no photo may be left behind either
            throw $e;
        }

        if ($data['status'] !== 'RECOVERED') {
            $this->alert($animal, $user->user_id,
                ($data['severity'] === 'SEVERE' ? 'Severe case: ' : 'Disease case: ') . $animal->tag_code,
                "{$data['disease_name']} reported on {$animal->tag_code} ({$this->lower($data['severity'])}).", $caseId);
        }
        Audit::log($request, 'CREATE_DISEASE_CASE', 'disease_cases', $caseId, ['tag_code' => $animal->tag_code, 'disease' => $data['disease_name'], 'photos' => count($stored)]);

        return $this->show($request, $caseId)->setStatusCode(201);
    }

    /** Edit a case, including updating its status (03_03_09, 03_03_11). */
    public function update(Request $request, int $id): JsonResponse
    {
        $case   = $this->findCase($request, $id);
        $animal = $this->findScopedAnimal($request, (int) $case->livestock_id);
        $data   = $request->validate($this->caseRules(), $this->messages());

        $this->assertDates($animal, $data);
        $recoveredOn = $this->recoveredOn($data);

        $new = [
            'disease_name' => $data['disease_name'], 'reported_on' => $data['reported_on'], 'severity' => $data['severity'],
            'treatment_method' => $data['treatment_method'], 'status' => $data['status'], 'recovered_on' => $recoveredOn,
            'notes' => $data['notes'] ?? null,
        ];

        $changes = [];
        foreach ($new as $field => $value) {
            if ((string) $case->{$field} !== (string) $value) { $changes[$field] = [$case->{$field}, $value]; }
        }

        if ($changes) {
            DB::transaction(function () use ($id, $new, $animal, $request, $case) {
                DB::table('disease_cases')->where('case_id', $id)->update($new + ['updated_at' => now()]);
                $this->syncHealth($animal, $request->user()->user_id, $id);
            });

            if (isset($changes['status'])) {
                $this->alert($animal, $request->user()->user_id, 'Case update: ' . $animal->tag_code,
                    "{$animal->tag_code}: {$case->disease_name} is now " . self::STATUS_WORDS[$new['status']] . '.', $id);
            }
            Audit::log($request, 'UPDATE_DISEASE_CASE', 'disease_cases', $id, ['changed' => $changes]);
        }

        return $this->show($request, $id);
    }

    /** Delete a case and its photos (03_03_11). The animal's health status is worked out again without it. */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $case   = $this->findCase($request, $id);
        $animal = $this->findScopedAnimal($request, (int) $case->livestock_id);
        $paths  = DB::table('disease_case_attachments')->where('case_id', $id)->pluck('storage_path')->all();

        DB::transaction(function () use ($id, $animal, $request) {
            DB::table('disease_cases')->where('case_id', $id)->delete();      // photo rows go with it (ON DELETE CASCADE)
            $this->syncHealth($animal, $request->user()->user_id, null);
        });

        $this->deleteFiles($paths);
        Storage::disk(self::DISK)->deleteDirectory("disease-cases/$id");
        Audit::log($request, 'DELETE_DISEASE_CASE', 'disease_cases', $id, ['tag_code' => $animal->tag_code, 'disease' => $case->disease_name]);

        return response()->json(['message' => 'Disease case deleted.']);
    }

    // ------------------------------------------------------------------ photos

    /** Add photos to an existing case. */
    public function addPhotos(Request $request, int $id): JsonResponse
    {
        $this->findCase($request, $id);

        $existing = DB::table('disease_case_attachments')->where('case_id', $id)->count();
        $room     = max(0, self::MAX_PHOTOS_PER_CASE - $existing);
        if ($room === 0) {
            throw ValidationException::withMessages(['attachments' => ['This case already has the maximum of ' . self::MAX_PHOTOS_PER_CASE . ' photos.']]);
        }

        // "required" is added to the existing rule list for 'attachments' (PHP's + would have kept only the left side).
        $rules = $this->photoRules($room);
        $rules['attachments'] = ['required', 'array', 'max:' . $room];
        $request->validate($rules, $this->messages());

        $stored = [];
        try {
            DB::transaction(function () use ($request, $id, &$stored) {
                foreach ($request->file('attachments', []) as $file) {
                    $this->storePhoto($request->user()->user_id, $id, $file, $stored);
                }
            });
        } catch (Throwable $e) {
            $this->deleteFiles($stored);
            throw $e;
        }

        return $this->show($request, $id)->setStatusCode(201);
    }

    public function deletePhoto(Request $request, int $id): JsonResponse
    {
        $photo = $this->findPhoto($request, $id);

        DB::table('disease_case_attachments')->where('attachment_id', $id)->delete();
        $this->deleteFiles([$photo->storage_path]);

        return response()->json(['message' => 'Photo deleted.']);
    }

    /** Sends the image itself, only to someone who may see the case. */
    public function photoFile(Request $request, int $id): Response
    {
        $photo = $this->findPhoto($request, $id);
        abort_unless(Storage::disk(self::DISK)->exists($photo->storage_path), 404, 'The photo file is missing.');

        return response()->file(Storage::disk(self::DISK)->path($photo->storage_path), [
            'Content-Type'           => $photo->mime_type,
            'Content-Disposition'    => 'inline',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control'          => 'private, max-age=3600',
        ]);
    }

    // ------------------------------------------------------------------ helpers

    /** Cases of animals this user may see, with the joins every query needs. Callers add select() and filters. */
    private function baseCases(Request $request, ?int $adminFarmFilter)
    {
        $user  = $request->user();
        $query = DB::table('disease_cases as c')
            ->join('livestock as l', 'l.livestock_id', '=', 'c.livestock_id')->whereNull('l.deleted_at');

        if ($user->role !== 'ADMIN') {
            $query->where('l.farm_id', $user->farm_id ?? 0);       // no farm yet => nothing
        } elseif ($adminFarmFilter) {
            $query->where('l.farm_id', $adminFarmFilter);
        }

        return $query;
    }

    private function caseQuery(Request $request, ?int $adminFarmFilter)
    {
        return $this->baseCases($request, $adminFarmFilter)
            ->join('farms as f', 'f.farm_id', '=', 'l.farm_id')
            ->join('users as u', 'u.user_id', '=', 'c.reported_by')
            ->select('c.case_id', 'c.livestock_id', 'c.disease_name', 'c.reported_on', 'c.severity', 'c.treatment_method', 'c.status',
                     'c.recovered_on', 'c.notes', 'c.created_at', 'c.updated_at',
                     'l.tag_code', 'l.name as animal_name', 'l.species', 'l.birth_date', 'l.health_status', 'l.farm_id', 'f.farm_name',
                     'u.full_name as reported_by_name')
            ->selectSub(DB::table('disease_case_attachments as a')->selectRaw('COUNT(*)')->whereColumn('a.case_id', 'c.case_id'), 'attachments_count');
    }

    private function findCase(Request $request, int $id): object
    {
        $row = $this->caseQuery($request, null)->where('c.case_id', $id)->first();
        abort_if(! $row, 404, 'Disease case not found.');
        return $row;
    }

    private function findPhoto(Request $request, int $id): object
    {
        $row = $this->baseCases($request, null)
            ->join('disease_case_attachments as a', 'a.case_id', '=', 'c.case_id')
            ->where('a.attachment_id', $id)
            ->first(['a.attachment_id', 'a.case_id', 'a.storage_path', 'a.mime_type']);
        abort_if(! $row, 404, 'Photo not found.');
        return $row;
    }

    private function caseRow(object $r): array
    {
        return [
            'case_id'            => $r->case_id,
            'livestock_id'       => $r->livestock_id,
            'tag_code'           => $r->tag_code,
            'animal_name'        => $r->animal_name,
            'species'            => $r->species,
            'birth_date'         => $r->birth_date,
            'animal_health'      => $r->health_status,
            'farm_id'            => $r->farm_id,
            'farm_name'          => $r->farm_name,
            'disease_name'       => $r->disease_name,
            'reported_on'        => $r->reported_on,
            'severity'           => $r->severity,
            'treatment_method'   => $r->treatment_method,
            'status'             => $r->status,
            'recovered_on'       => $r->recovered_on,
            'notes'              => $r->notes,
            'reported_by_name'   => $r->reported_by_name,
            'attachments_count'  => (int) $r->attachments_count,
            'created_at'         => $r->created_at,
            'updated_at'         => $r->updated_at,
        ];
    }

    private function caseRules(): array
    {
        return [
            'disease_name'     => ['required', 'string', 'max:150'],
            'reported_on'      => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'severity'         => ['required', Rule::in(self::SEVERITIES)],
            'treatment_method' => ['required', 'string', 'max:2000'],
            'status'           => ['required', Rule::in(self::STATUSES)],
            'recovered_on'     => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'notes'            => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** PNG or JPG only. "mimetypes" and "mimes" both look inside the file, so renaming virus.exe to photo.jpg does not help. */
    private function photoRules(int $maxFiles): array
    {
        return [
            'attachments'   => ['nullable', 'array', 'max:' . $maxFiles],
            'attachments.*' => ['file', 'mimetypes:image/png,image/jpeg', 'mimes:png,jpg,jpeg', 'max:5120'],
        ];
    }

    private function messages(): array
    {
        return [
            'attachments.max'             => 'You can attach at most :max photos at a time.',
            'attachments.*.mimetypes'     => 'Photos must be PNG or JPG images.',
            'attachments.*.mimes'         => 'Photos must be PNG or JPG images.',
            'attachments.*.max'           => 'Each photo must be 5 MB or smaller.',
            'attachments.*.uploaded'      => 'A photo could not be uploaded. It may be larger than the server allows.',
            'reported_on.before_or_equal' => 'The date cannot be in the future.',
        ];
    }

    private function assertDates(Livestock $animal, array $data): void
    {
        if ($data['reported_on'] < Carbon::parse($animal->birth_date)->toDateString()) {
            throw ValidationException::withMessages(['reported_on' => ['The date cannot be before the animal was born.']]);
        }
    }

    /** RECOVERED needs a recovery date (today unless given); every other status must have none (the database insists). */
    private function recoveredOn(array $data): ?string
    {
        if ($data['status'] !== 'RECOVERED') {
            return null;
        }
        $date = $data['recovered_on'] ?? Carbon::today()->toDateString();
        if ($date < $data['reported_on']) {
            throw ValidationException::withMessages(['recovered_on' => ['The recovery date cannot be before the case was reported.']]);
        }
        return $date;
    }

    private function storePhoto(int $userId, int $caseId, UploadedFile $file, array &$stored): void
    {
        $mime = $file->getMimeType();                                   // read from the file's content
        $ext  = $mime === 'image/png' ? 'png' : 'jpg';
        $path = $file->storeAs("disease-cases/$caseId", Str::random(40) . '.' . $ext, self::DISK);
        $stored[] = $path;

        $name = preg_replace('/[\x00-\x1F\x7F\/\\\\]/', '_', basename((string) $file->getClientOriginalName()));
        DB::table('disease_case_attachments')->insert([
            'case_id'           => $caseId,
            'original_filename' => Str::limit($name ?: 'photo.' . $ext, 250, ''),
            'storage_path'      => $path,
            'mime_type'         => $mime,
            'file_size_bytes'   => $file->getSize(),
            'uploaded_by'       => $userId,
            'uploaded_at'       => now(),
        ]);
    }

    private function deleteFiles(array $paths): void
    {
        foreach ($paths as $path) {
            Storage::disk(self::DISK)->delete($path);
        }
    }

    /** Re-work the animal's health status from its open cases and keep the history (03_03_10). */
    private function syncHealth(Livestock $animal, int $actorId, ?int $caseId): void
    {
        $animal->refresh();
        $open = DB::table('disease_cases')->where('livestock_id', $animal->livestock_id)
            ->where('status', '<>', 'RECOVERED')->pluck('status')->all();

        $old = $animal->health_status;
        $new = HealthStatusRules::target($old, $open);
        if ($old === $new) {
            return;
        }

        $animal->health_status = $new;
        $animal->save();

        DB::table('health_status_history')->insert([
            'livestock_id'  => $animal->livestock_id,
            'old_status'    => $old,
            'new_status'    => $new,
            'change_source' => 'DISEASE_CASE',
            'source_id'     => $caseId,
            'changed_by'    => $actorId,
            'changed_at'    => now(),
        ]);
    }

    /** Tell every active admin and every active farmer of this animal's farm, except the person who did it. */
    private function alert(Livestock $animal, int $actorId, string $title, string $message, int $caseId): void
    {
        $farmers = DB::table('users')->where('role', 'FARMER')->where('account_status', 'ACTIVE')
            ->where('farm_id', $animal->farm_id)->where('user_id', '<>', $actorId)->pluck('user_id')->all();

        Notify::users(array_merge(Notify::adminIds($actorId), $farmers), 'DISEASE_ALERT', $title, $message, 'DISEASE_CASE', $caseId);
    }

    private function lower(string $word): string
    {
        return strtolower($word);
    }
}
