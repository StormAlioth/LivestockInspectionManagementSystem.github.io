<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ScopesToFarm;
use App\Support\Audit;
use App\Support\Notify;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Health Management > Vaccination Records (LIMS_03_02).
 *
 * ACCESS: a farmer only sees and changes appointments/vaccinations of animals on their own farm; an admin sees every farm.
 * APPROVAL (03_02_08): the admin first inquires with a veterinary clinic, then approves (naming the clinic) or rejects (with a reason).
 * "Overdue" is never stored: it is a PENDING or APPROVED appointment whose date has already passed.
 */
class VaccinationController extends Controller
{
    use ScopesToFarm;

    private const SPECIES  = ['COW', 'GOAT', 'CHICKEN'];
    private const STATES   = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'OVERDUE'];
    private const PHONE    = '/^[0-9+()\- ]{7,20}$/';

    // ------------------------------------------------------------------ lists and cards

    /** Dropdown "Vaccine type": active types that suit the species. */
    public function vaccineTypes(Request $request): JsonResponse
    {
        $f = $request->validate(['species' => ['nullable', Rule::in(self::SPECIES)]]);

        $rows = DB::table('vaccine_types')->where('is_active', 1)
            ->when($f['species'] ?? null, fn ($q, $sp) => $q->where(fn ($q2) => $q2->whereNull('species')->orWhere('species', $sp)))
            ->orderBy('name')
            ->get(['vaccine_type_id', 'name', 'species', 'booster_interval_days']);

        return response()->json(['data' => $rows]);
    }

    /** The three cards (03_02_01) plus how many requests still wait for a decision. */
    public function summary(Request $request): JsonResponse
    {
        $f = $request->validate(['species' => ['nullable', Rule::in(self::SPECIES)], 'farm_id' => ['nullable', 'integer']]);

        $records = DB::table('vaccination_records as vr')
            ->join('livestock as l', 'l.livestock_id', '=', 'vr.livestock_id')->whereNull('l.deleted_at');
        $this->limitToFarm($records, $request, 'l.farm_id', $f['farm_id'] ?? null);
        if (! empty($f['species'])) { $records->where('l.species', $f['species']); }

        $boosters = DB::table('v_vaccination_status as s')->join('livestock as l', 'l.livestock_id', '=', 's.livestock_id');
        $this->limitToFarm($boosters, $request, 'l.farm_id', $f['farm_id'] ?? null);
        if (! empty($f['species'])) { $boosters->where('l.species', $f['species']); }
        $counts = $boosters->selectRaw("COALESCE(SUM(s.status = 'DUE_SOON'), 0) AS due_soon, COALESCE(SUM(s.status = 'OVERDUE'), 0) AS overdue")->first();

        $waiting = $this->appointmentQuery($request, $f['farm_id'] ?? null)
            ->where('a.status', 'PENDING')->where('a.appointment_date', '>=', $this->today());
        if (! empty($f['species'])) { $waiting->where('l.species', $f['species']); }

        return response()->json(['summary' => [
            'total_vaccinations' => $records->count(),
            'due_soon'           => (int) $counts->due_soon,
            'overdue'            => (int) $counts->overdue,
            'awaiting_decision'  => $waiting->count(),
        ]]);
    }

    /** Latest dose per animal and vaccine with its booster state (up to date / due soon / overdue). */
    public function status(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status'   => ['nullable', Rule::in(['UP_TO_DATE', 'DUE_SOON', 'OVERDUE'])],
            'species'  => ['nullable', Rule::in(self::SPECIES)],
            'search'   => ['nullable', 'string', 'max:100'],
            'farm_id'  => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = DB::table('v_vaccination_status as s')
            ->join('livestock as l', 'l.livestock_id', '=', 's.livestock_id')
            ->join('farms as f', 'f.farm_id', '=', 'l.farm_id')
            ->join('vaccine_types as v', 'v.vaccine_type_id', '=', 's.vaccine_type_id');
        $this->limitToFarm($query, $request, 'l.farm_id', $f['farm_id'] ?? null);

        if (! empty($f['status']))  { $query->where('s.status', $f['status']); }
        if (! empty($f['species'])) { $query->where('l.species', $f['species']); }
        if (! empty($f['search'])) {
            $like = '%' . addcslashes($f['search'], '%_\\') . '%';
            $query->where(fn ($q) => $q->where('l.tag_code', 'like', $like)->orWhere('l.name', 'like', $like)->orWhere('v.name', 'like', $like));
        }

        return response()->json(
            $query->select('s.livestock_id', 'l.tag_code', 'l.name as animal_name', 'l.species', 'f.farm_name',
                           'v.name as vaccine_name', 's.administered_on', 's.booster_due_date', 's.status')
                ->orderByRaw("FIELD(s.status, 'OVERDUE', 'DUE_SOON', 'UP_TO_DATE')")
                ->orderByRaw('s.booster_due_date IS NULL')->orderBy('s.booster_due_date')->orderBy('l.tag_code')
                ->paginate($f['per_page'] ?? 10)
        );
    }

    /** Every dose given to one animal (animal profile). */
    public function animalVaccinations(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);

        $rows = DB::table('vaccination_records as vr')
            ->join('vaccine_types as v', 'v.vaccine_type_id', '=', 'vr.vaccine_type_id')
            ->join('users as u', 'u.user_id', '=', 'vr.recorded_by')
            ->where('vr.livestock_id', $animal->livestock_id)
            ->orderByDesc('vr.administered_on')->orderByDesc('vr.vaccination_id')
            ->get(['vr.vaccination_id', 'v.name as vaccine_name', 'vr.administered_on', 'vr.dosage', 'vr.administered_by',
                   'vr.booster_due_date', 'vr.notes', 'u.full_name as recorded_by']);

        return response()->json(['data' => $rows]);
    }

    // ------------------------------------------------------------------ appointments: read

    /** Appointment history, filterable by the state the user SEES (so "Pending" never includes overdue ones). */
    public function appointments(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status'   => ['nullable', Rule::in(self::STATES)],
            'search'   => ['nullable', 'string', 'max:100'],
            'farm_id'  => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $this->appointmentQuery($request, $f['farm_id'] ?? null);
        $today = $this->today();

        match ($f['status'] ?? null) {
            null                       => null,
            'OVERDUE'                  => $query->whereIn('a.status', ['PENDING', 'APPROVED'])->where('a.appointment_date', '<', $today),
            'PENDING', 'APPROVED'      => $query->where('a.status', $f['status'])->where('a.appointment_date', '>=', $today),
            default                    => $query->where('a.status', $f['status']),
        };
        if (! empty($f['search'])) {
            $like = '%' . addcslashes($f['search'], '%_\\') . '%';
            $query->where(fn ($q) => $q->where('l.tag_code', 'like', $like)->orWhere('l.name', 'like', $like)->orWhere('v.name', 'like', $like));
        }

        return response()->json(
            $query->orderByDesc('a.appointment_date')->orderByDesc('a.appointment_time')->orderByDesc('a.appointment_id')
                ->paginate($f['per_page'] ?? 10)->through(fn ($r) => $this->appointmentRow($r))
        );
    }

    /** "Upcoming Vaccination Appointments" with date and time (03_02_05). */
    public function upcoming(Request $request): JsonResponse
    {
        $f = $request->validate(['farm_id' => ['nullable', 'integer']]);

        $rows = $this->appointmentQuery($request, $f['farm_id'] ?? null)
            ->whereIn('a.status', ['PENDING', 'APPROVED'])->where('a.appointment_date', '>=', $this->today())
            ->orderBy('a.appointment_date')->orderBy('a.appointment_time')->limit(8)->get();

        return response()->json(['data' => $rows->map(fn ($r) => $this->appointmentRow($r))->all()]);
    }

    /** One month of the Vaccination Calendar (03_02_06, 03_02_07): Pending, Approved, and Overdue ones. */
    public function calendar(Request $request): JsonResponse
    {
        $f = $request->validate([
            'month'   => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'farm_id' => ['nullable', 'integer'],
        ]);

        $first = Carbon::createFromFormat('Y-m-d', ($f['month'] ?? Carbon::today()->format('Y-m')) . '-01')->startOfDay();
        $last  = $first->copy()->endOfMonth();

        $rows = $this->appointmentQuery($request, $f['farm_id'] ?? null)
            ->whereIn('a.status', ['PENDING', 'APPROVED'])
            ->whereBetween('a.appointment_date', [$first->toDateString(), $last->toDateString()])
            ->orderBy('a.appointment_date')->orderBy('a.appointment_time')->get();

        return response()->json(['month' => $first->format('Y-m'), 'data' => $rows->map(fn ($r) => $this->appointmentRow($r))->all()]);
    }

    // ------------------------------------------------------------------ appointments: request, change, decide

    /** Request Vaccination Appointment (03_02_02 to 03_02_04). Always starts as PENDING. */
    public function requestAppointment(Request $request): JsonResponse
    {
        $data   = $request->validate(['livestock_id' => ['required', 'integer']] + $this->slotRules() + [
            'vaccine_type_id' => ['required', 'integer'],
            'contact_number'  => ['required', 'string', 'regex:' . self::PHONE],
            'location_id'     => ['nullable', 'integer'],
            'notes'           => ['nullable', 'string', 'max:1000'],
        ], ['contact_number.regex' => 'Enter a valid phone number (digits, spaces, + ( ) - only).']);

        $animal = $this->findScopedAnimal($request, (int) $data['livestock_id']);   // 404 for another farm's animal
        $this->assertVaccineFits((int) $data['vaccine_type_id'], $animal->species);
        $this->assertTimeNotPast($data['appointment_date'], $data['appointment_time']);
        $this->assertLocationBelongs($data['location_id'] ?? null, (int) $animal->farm_id);

        $duplicate = DB::table('vaccination_appointments')
            ->where('livestock_id', $animal->livestock_id)->where('vaccine_type_id', $data['vaccine_type_id'])
            ->where('appointment_date', $data['appointment_date'])->whereIn('status', ['PENDING', 'APPROVED'])->exists();
        if ($duplicate) {
            throw ValidationException::withMessages(['appointment_date' => ['This animal already has a pending or approved appointment for this vaccine on that date.']]);
        }

        $user = $request->user();
        $id = DB::table('vaccination_appointments')->insertGetId([
            'livestock_id'     => $animal->livestock_id,
            'vaccine_type_id'  => $data['vaccine_type_id'],
            'requested_by'     => $user->user_id,
            'appointment_date' => $data['appointment_date'],
            'appointment_time' => $data['appointment_time'] . ':00',
            'location_id'      => $data['location_id'] ?? null,
            'contact_number'   => $data['contact_number'],
            'notes'            => $data['notes'] ?? null,
            'status'           => 'PENDING',
            'created_at'       => now(),
            'updated_at'       => now(),
        ]);

        $vaccine = DB::table('vaccine_types')->where('vaccine_type_id', $data['vaccine_type_id'])->value('name');
        Notify::users(Notify::adminIds($user->user_id), 'VET', 'New appointment request',
            "{$user->full_name} requested {$vaccine} for {$animal->tag_code} on {$data['appointment_date']} at {$data['appointment_time']}.", 'APPOINTMENT', $id);

        return response()->json(['appointment' => $this->appointmentRow($this->findAppointment($request, $id))], 201);
    }

    /** Reschedule a PENDING appointment (03_02_09). It stays pending, so the admin decides on the new slot. */
    public function reschedule(Request $request, int $id): JsonResponse
    {
        $appt = $this->findAppointment($request, $id);
        if ($appt->status !== 'PENDING') {
            throw ValidationException::withMessages(['status' => ['Only pending appointments can be rescheduled.']]);
        }

        $data = $request->validate($this->slotRules() + ['notes' => ['nullable', 'string', 'max:1000']]);
        $this->assertTimeNotPast($data['appointment_date'], $data['appointment_time']);

        DB::table('vaccination_appointments')->where('appointment_id', $id)->update([
            'appointment_date' => $data['appointment_date'],
            'appointment_time' => $data['appointment_time'] . ':00',
            'notes'            => array_key_exists('notes', $data) ? $data['notes'] : $appt->notes,
            'updated_at'       => now(),
        ]);

        $user = $request->user();
        Notify::users(Notify::adminIds($user->user_id), 'VET', 'Appointment rescheduled',
            "{$appt->tag_code}: {$appt->vaccine_name} moved to {$data['appointment_date']} at {$data['appointment_time']}.", 'APPOINTMENT', $id);
        Audit::log($request, 'RESCHEDULE_APPOINTMENT', 'vaccination_appointments', $id, ['from' => [$appt->appointment_date, substr($appt->appointment_time, 0, 5)], 'to' => [$data['appointment_date'], $data['appointment_time']]]);

        return response()->json(['appointment' => $this->appointmentRow($this->findAppointment($request, $id))]);
    }

    /** Cancel. Farmers: pending only. Admins: pending or approved (for example the clinic can no longer attend). */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $appt    = $this->findAppointment($request, $id);
        $isAdmin = $request->user()->role === 'ADMIN';
        $allowed = $isAdmin ? ['PENDING', 'APPROVED'] : ['PENDING'];

        if (! in_array($appt->status, $allowed, true)) {
            throw ValidationException::withMessages(['status' => [$isAdmin
                ? 'Only pending or approved appointments can be cancelled.'
                : 'Only pending appointments can be cancelled. Please ask the administrator about approved ones.']]);
        }

        DB::table('vaccination_appointments')->where('appointment_id', $id)->update(['status' => 'CANCELLED', 'updated_at' => now()]);

        $user = $request->user();
        $text = "{$appt->tag_code}: the {$appt->vaccine_name} appointment on {$appt->appointment_date} was cancelled by {$user->full_name}.";
        Notify::users(array_merge(Notify::adminIds($user->user_id), (int) $appt->requested_by !== (int) $user->user_id ? [(int) $appt->requested_by] : []),
            'VET', 'Appointment cancelled', $text, 'APPOINTMENT', $id);
        Audit::log($request, 'CANCEL_APPOINTMENT', 'vaccination_appointments', $id, ['was' => $appt->status]);

        return response()->json(['appointment' => $this->appointmentRow($this->findAppointment($request, $id))]);
    }

    /** ADMIN: approve after the clinic has confirmed (03_02_08). The clinic's name is required. */
    public function approve(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'vet_clinic_name' => ['required', 'string', 'max:150'],
            'review_remarks'  => ['nullable', 'string', 'max:1000'],
        ]);

        $appt = $this->findAppointment($request, $id);
        if ($appt->appointment_date < $this->today()) {
            throw ValidationException::withMessages(['status' => ['The appointment date has already passed. Ask the farmer to reschedule it first.']]);
        }

        return $this->decide($request, $appt, 'APPROVED', $data['vet_clinic_name'], $data['review_remarks'] ?? null);
    }

    /** ADMIN: reject, giving the reason (for example what the clinic replied). */
    public function reject(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'review_remarks'  => ['required', 'string', 'max:1000'],
            'vet_clinic_name' => ['nullable', 'string', 'max:150'],
        ]);

        return $this->decide($request, $this->findAppointment($request, $id), 'REJECTED', $data['vet_clinic_name'] ?? null, $data['review_remarks']);
    }

    private function decide(Request $request, object $appt, string $decision, ?string $clinic, ?string $remarks): JsonResponse
    {
        $user = $request->user();

        // The WHERE status = 'PENDING' makes sure two admins cannot decide the same request twice.
        $changed = DB::table('vaccination_appointments')
            ->where('appointment_id', $appt->appointment_id)->where('status', 'PENDING')
            ->update(['status' => $decision, 'reviewed_by' => $user->user_id, 'reviewed_at' => now(),
                      'vet_clinic_name' => $clinic, 'review_remarks' => $remarks, 'updated_at' => now()]);

        if (! $changed) {
            throw ValidationException::withMessages(['status' => ['This request has already been decided or cancelled. Please reload the page.']]);
        }

        $word = $decision === 'APPROVED' ? 'approved' : 'rejected';
        if ((int) $appt->requested_by !== (int) $user->user_id) {
            Notify::users([(int) $appt->requested_by], 'VET', 'Appointment ' . $word,
                "{$appt->tag_code}: your {$appt->vaccine_name} appointment on {$appt->appointment_date} was {$word}." . ($remarks ? " {$remarks}" : ''),
                'APPOINTMENT', $appt->appointment_id);
        }
        Audit::log($request, $decision === 'APPROVED' ? 'APPROVE_APPOINTMENT' : 'REJECT_APPOINTMENT', 'vaccination_appointments', $appt->appointment_id,
            ['vet_clinic_name' => $clinic]);

        return response()->json(['appointment' => $this->appointmentRow($this->findAppointment($request, $appt->appointment_id))]);
    }

    // ------------------------------------------------------------------ recording what was actually given

    /**
     * Record a vaccination that was given. With appointment_id (ADMIN only) it completes that approved appointment.
     * Without it, either role can log a past vaccination on an animal they may access.
     * The booster date is suggested from the vaccine's interval when the form does not send one.
     */
    public function recordVaccination(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);
        $user   = $request->user();

        $data = $request->validate([
            'vaccine_type_id'  => ['required', 'integer'],
            'administered_on'  => ['required', 'date_format:Y-m-d', 'before_or_equal:today', 'after_or_equal:' . Carbon::parse($animal->birth_date)->toDateString()],
            'dosage'           => ['nullable', 'string', 'max:50'],
            'administered_by'  => ['nullable', 'string', 'max:150'],
            'booster_due_date' => ['nullable', 'date_format:Y-m-d', 'after:administered_on'],
            'notes'            => ['nullable', 'string', 'max:1000'],
            'appointment_id'   => ['nullable', 'integer'],
        ], [
            'administered_on.before_or_equal' => 'The vaccination date cannot be in the future.',
            'administered_on.after_or_equal'  => 'The vaccination date cannot be before the animal was born.',
            'booster_due_date.after'          => 'The booster date must be after the vaccination date.',
        ]);

        $this->assertVaccineFits((int) $data['vaccine_type_id'], $animal->species);

        $appointment = null;
        if (! empty($data['appointment_id'])) {
            abort_if($user->role !== 'ADMIN', 403, 'Only an administrator can complete an appointment.');
            $appointment = $this->findAppointment($request, (int) $data['appointment_id']);
            if ($appointment->status !== 'APPROVED' || (int) $appointment->livestock_id !== (int) $animal->livestock_id || (int) $appointment->vaccine_type_id !== (int) $data['vaccine_type_id']) {
                throw ValidationException::withMessages(['appointment_id' => ['That appointment is not an approved appointment for this animal and vaccine.']]);
            }
        }

        $booster = $data['booster_due_date'] ?? null;
        if (! $request->has('booster_due_date')) {
            $interval = DB::table('vaccine_types')->where('vaccine_type_id', $data['vaccine_type_id'])->value('booster_interval_days');
            $booster  = $interval ? Carbon::parse($data['administered_on'])->addDays((int) $interval)->toDateString() : null;
        }

        $recordId = DB::transaction(function () use ($animal, $data, $booster, $user, $appointment) {
            $recordId = DB::table('vaccination_records')->insertGetId([
                'livestock_id'     => $animal->livestock_id,
                'vaccine_type_id'  => $data['vaccine_type_id'],
                'appointment_id'   => $appointment?->appointment_id,
                'administered_on'  => $data['administered_on'],
                'dosage'           => $data['dosage'] ?? null,
                'administered_by'  => $data['administered_by'] ?? ($appointment?->vet_clinic_name),
                'booster_due_date' => $booster,
                'notes'            => $data['notes'] ?? null,
                'recorded_by'      => $user->user_id,
                'created_at'       => now(),
            ]);
            if ($appointment) {
                DB::table('vaccination_appointments')->where('appointment_id', $appointment->appointment_id)
                    ->update(['status' => 'COMPLETED', 'updated_at' => now()]);
            }
            return $recordId;
        });

        if ($appointment) {
            Audit::log($request, 'COMPLETE_APPOINTMENT', 'vaccination_appointments', $appointment->appointment_id, ['vaccination_id' => $recordId]);
            if ((int) $appointment->requested_by !== (int) $user->user_id) {
                Notify::users([(int) $appointment->requested_by], 'VACCINATION', 'Vaccination completed',
                    "{$animal->tag_code} received {$appointment->vaccine_name} on {$data['administered_on']}." . ($booster ? " Next booster due {$booster}." : ''),
                    'LIVESTOCK', $animal->livestock_id);
            }
        }

        return response()->json(['vaccination_id' => $recordId, 'booster_due_date' => $booster], 201);
    }

    // ------------------------------------------------------------------ helpers

    private function today(): string
    {
        return Carbon::today()->toDateString();
    }

    private function limitToFarm($query, Request $request, string $column, ?int $adminFarmFilter = null): void
    {
        $user = $request->user();
        if ($user->role !== 'ADMIN') {
            $query->where($column, $user->farm_id ?? 0);        // no farm yet => nothing
        } elseif ($adminFarmFilter) {
            $query->where($column, $adminFarmFilter);
        }
    }

    /** Appointments of animals this user may see, with everything the pages show. Callers add their own filters/order. */
    private function appointmentQuery(Request $request, ?int $adminFarmFilter)
    {
        $query = DB::table('vaccination_appointments as a')
            ->join('livestock as l', 'l.livestock_id', '=', 'a.livestock_id')->whereNull('l.deleted_at')
            ->join('farms as f', 'f.farm_id', '=', 'l.farm_id')
            ->join('vaccine_types as v', 'v.vaccine_type_id', '=', 'a.vaccine_type_id')
            ->join('users as req', 'req.user_id', '=', 'a.requested_by')
            ->leftJoin('users as rev', 'rev.user_id', '=', 'a.reviewed_by')
            ->leftJoin('farm_locations as loc', 'loc.location_id', '=', 'a.location_id')
            ->select('a.appointment_id', 'a.livestock_id', 'a.vaccine_type_id', 'a.requested_by', 'a.appointment_date', 'a.appointment_time',
                     'a.location_id', 'a.contact_number', 'a.notes', 'a.status', 'a.reviewed_at', 'a.vet_clinic_name', 'a.review_remarks', 'a.created_at',
                     'l.tag_code', 'l.name as animal_name', 'l.species', 'l.farm_id', 'f.farm_name', 'v.name as vaccine_name',
                     'loc.name as location_name', 'req.full_name as requested_by_name', 'rev.full_name as reviewed_by_name');
        $this->limitToFarm($query, $request, 'l.farm_id', $adminFarmFilter);

        return $query;
    }

    /** One appointment this user may see, or a 404 (so another farm's appointments do not reveal themselves). */
    private function findAppointment(Request $request, int $id): object
    {
        $row = $this->appointmentQuery($request, null)->where('a.appointment_id', $id)->first();
        abort_if(! $row, 404, 'Appointment not found.');
        return $row;
    }

    private function appointmentRow(object $r): array
    {
        $overdue = in_array($r->status, ['PENDING', 'APPROVED'], true) && $r->appointment_date < $this->today();

        return [
            'appointment_id'     => $r->appointment_id,
            'livestock_id'       => $r->livestock_id,
            'tag_code'           => $r->tag_code,
            'animal_name'        => $r->animal_name,
            'species'            => $r->species,
            'farm_id'            => $r->farm_id,
            'farm_name'          => $r->farm_name,
            'vaccine_type_id'    => $r->vaccine_type_id,
            'vaccine_name'       => $r->vaccine_name,
            'appointment_date'   => $r->appointment_date,
            'appointment_time'   => substr($r->appointment_time, 0, 5),
            'location_id'        => $r->location_id,
            'location_name'      => $r->location_name,
            'contact_number'     => $r->contact_number,
            'notes'              => $r->notes,
            'status'             => $r->status,
            'calendar_state'     => $overdue ? 'OVERDUE' : $r->status,       // what the calendar/list shows
            'requested_by'       => $r->requested_by,
            'requested_by_name'  => $r->requested_by_name,
            'reviewed_by_name'   => $r->reviewed_by_name,
            'reviewed_at'        => $r->reviewed_at,
            'vet_clinic_name'    => $r->vet_clinic_name,
            'review_remarks'     => $r->review_remarks,
        ];
    }

    private function slotRules(): array
    {
        return [
            'appointment_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'appointment_time' => ['required', 'date_format:H:i'],
        ];
    }

    private function assertTimeNotPast(string $date, string $time): void
    {
        if ($date === $this->today() && $time < Carbon::now()->format('H:i')) {
            throw ValidationException::withMessages(['appointment_time' => ['That time has already passed today.']]);
        }
    }

    private function assertVaccineFits(int $vaccineTypeId, string $species): void
    {
        $type = DB::table('vaccine_types')->where('vaccine_type_id', $vaccineTypeId)->where('is_active', 1)->first();

        if (! $type) {
            throw ValidationException::withMessages(['vaccine_type_id' => ['Choose a valid vaccine type.']]);
        }
        if ($type->species !== null && $type->species !== $species) {
            throw ValidationException::withMessages(['vaccine_type_id' => ['This vaccine is not meant for this species.']]);
        }
    }

    private function assertLocationBelongs(?int $locationId, int $farmId): void
    {
        if ($locationId && ! DB::table('farm_locations')->where('location_id', $locationId)->where('farm_id', $farmId)->exists()) {
            throw ValidationException::withMessages(['location_id' => ['Choose one of this farm\'s locations.']]);
        }
    }
}
