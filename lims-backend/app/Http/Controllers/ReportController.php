<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Reporting & Analytics (LIMS_04): the Livestock, Health and Vaccination reports of sketch 5.9.
 *
 * The server only works out the report DATA. The PDF and CSV files are made in the browser from that same data,
 * so an export always contains exactly what was shown on screen (LIMS_04_05_01).
 *
 * ACCESS: a farmer's reports only ever cover their own farm. An admin covers every farm, or one farm via farm_id.
 *
 * WHAT THE DATES MEAN (stated on the page too):
 *   Livestock    animals acquired within the dates
 *   Health       the current health picture is always "now"; the dates apply to the period figures
 *                (cases reported / recovered and inspections done in the period)
 *   Vaccination  doses given within the dates; boosters and appointments are always "now"
 */
class ReportController extends Controller
{
    private const TYPES     = ['livestock' => 'LIVESTOCK', 'health' => 'HEALTH', 'vaccination' => 'VACCINATION'];
    private const SPECIES   = ['COW' => 'Cows', 'GOAT' => 'Goats', 'CHICKEN' => 'Chickens'];
    private const STATUSES  = ['HEALTHY', 'UNDER_OBSERVATION', 'SICK', 'UNDER_TREATMENT', 'QUARANTINED'];
    private const ATTENTION = ['SICK', 'UNDER_TREATMENT', 'QUARANTINED'];
    private const MAX_ROWS  = 5000;

    /** Work out a report (nothing is recorded). Used to show it and to download an earlier one again. */
    public function show(Request $request, string $type): JsonResponse
    {
        return response()->json(['report' => $this->build($request, $type, $this->filters($request))]);
    }

    /** "Generate Report": work it out AND remember it in Recent Reports. */
    public function generate(Request $request, string $type): JsonResponse
    {
        $filters = $this->filters($request);
        $report  = $this->build($request, $type, $filters);
        $user    = $request->user();

        $name = ucfirst($type) . ' Report - ' . ($filters['species'] ? self::SPECIES[$filters['species']] : 'All species')
              . ($filters['date_from'] || $filters['date_to'] ? ' (' . ($filters['date_from'] ?? 'start') . ' to ' . ($filters['date_to'] ?? 'today') . ')' : '');

        $id = DB::table('generated_reports')->insertGetId([
            'generated_by'   => $user->user_id,
            'farm_id'        => $user->role === 'ADMIN' ? $filters['farm_id'] : $user->farm_id,
            'report_type'    => self::TYPES[$type],
            'report_name'    => $name,
            'species_filter' => $filters['species'],
            'date_from'      => $filters['date_from'],
            'date_to'        => $filters['date_to'],
            'parameters'     => json_encode($filters),
            'generated_at'   => now(),
        ]);

        return response()->json(['report' => $report, 'history' => $this->historyRow(DB::table('generated_reports')->where('report_id', $id)->first())], 201);
    }

    /** "Recent Reports": the caller's own last ten. */
    public function history(Request $request): JsonResponse
    {
        $rows = DB::table('generated_reports')->where('generated_by', $request->user()->user_id)
            ->orderByDesc('generated_at')->orderByDesc('report_id')->limit(10)->get();

        return response()->json(['data' => $rows->map(fn ($r) => $this->historyRow($r))->all()]);
    }

    // ------------------------------------------------------------------ filters and scope

    private function filters(Request $request): array
    {
        $f = $request->validate([
            'species'   => ['nullable', Rule::in(array_keys(self::SPECIES))],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to'   => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'farm_id'   => ['nullable', 'integer', 'exists:farms,farm_id'],      // a real farm: it is stored with the report
        ]);

        return [
            'species'   => $f['species'] ?? null,
            'date_from' => $f['date_from'] ?? null,
            'date_to'   => $f['date_to'] ?? null,
            'farm_id'   => $request->user()->role === 'ADMIN' ? ($f['farm_id'] ?? null) : null,   // farmers cannot pick a farm
        ];
    }

    private function scope($query, Request $request, array $filters, string $farmColumn)
    {
        $user = $request->user();
        if ($user->role !== 'ADMIN') {
            $query->where($farmColumn, $user->farm_id ?? 0);            // no farm yet => nothing
        } elseif ($filters['farm_id']) {
            $query->where($farmColumn, $filters['farm_id']);
        }
        return $query;
    }

    /** Live (not deleted) animals this user may see, narrowed by species. */
    private function animals(Request $request, array $filters)
    {
        $q = DB::table('livestock as l')->whereNull('l.deleted_at');
        if ($filters['species']) { $q->where('l.species', $filters['species']); }
        return $this->scope($q, $request, $filters, 'l.farm_id');
    }

    private function between($query, string $column, array $filters, bool $asDate = false)
    {
        $expr = $asDate ? "DATE($column)" : $column;
        if ($filters['date_from']) { $query->whereRaw("$expr >= ?", [$filters['date_from']]); }
        if ($filters['date_to'])   { $query->whereRaw("$expr <= ?", [$filters['date_to']]); }
        return $query;
    }

    private function farmLabel(Request $request, array $filters): string
    {
        $user = $request->user();
        $id   = $user->role === 'ADMIN' ? $filters['farm_id'] : $user->farm_id;
        if (! $id) { return $user->role === 'ADMIN' ? 'All farms' : 'No farm assigned'; }
        return (string) DB::table('farms')->where('farm_id', $id)->value('farm_name');
    }

    // ------------------------------------------------------------------ the three reports

    private function build(Request $request, string $type, array $filters): array
    {
        abort_unless(isset(self::TYPES[$type]), 404, 'Unknown report type.');

        $body = match ($type) {
            'livestock'   => $this->livestock($request, $filters),
            'health'      => $this->health($request, $filters),
            'vaccination' => $this->vaccination($request, $filters),
        };

        return ['type' => $type, 'generated_at' => Carbon::now()->toDateTimeString(), 'filters' => $filters,
                'farm_label' => $this->farmLabel($request, $filters)] + $body;
    }

    /** 04_02: population, by species, by age group, by farm location. */
    private function livestock(Request $request, array $filters): array
    {
        $base = fn () => $this->between($this->animals($request, $filters), 'l.acquisition_date', $filters);

        $species = $base()->select('l.species', DB::raw('SUM(l.quantity) AS animals'), DB::raw('COUNT(*) AS records'))->groupBy('l.species')->get()->keyBy('species');
        $bySpecies = [];
        foreach (self::SPECIES as $code => $label) {
            $bySpecies[] = ['species' => $code, 'label' => $label, 'animals' => (int) ($species[$code]->animals ?? 0), 'records' => (int) ($species[$code]->records ?? 0)];
        }

        $group = "CASE WHEN TIMESTAMPDIFF(MONTH, l.birth_date, CURDATE()) < 3 THEN 'Under 3 months'
                       WHEN TIMESTAMPDIFF(MONTH, l.birth_date, CURDATE()) < 12 THEN '3 to 11 months'
                       WHEN TIMESTAMPDIFF(MONTH, l.birth_date, CURDATE()) < 24 THEN '1 to 2 years'
                       ELSE 'Over 2 years' END";
        $ages = $base()->select(DB::raw("$group AS grp"), DB::raw('SUM(l.quantity) AS animals'), DB::raw('COUNT(*) AS records'))->groupBy('grp')->get()->keyBy('grp');
        $byAge = [];
        foreach (['Under 3 months', '3 to 11 months', '1 to 2 years', 'Over 2 years'] as $label) {
            $byAge[] = ['label' => $label, 'animals' => (int) ($ages[$label]->animals ?? 0), 'records' => (int) ($ages[$label]->records ?? 0)];
        }

        $byLocation = $base()->join('farms as f', 'f.farm_id', '=', 'l.farm_id')->leftJoin('farm_locations as loc', 'loc.location_id', '=', 'l.location_id')
            ->select(DB::raw("COALESCE(loc.name, 'No location set') AS location"), 'f.farm_name', DB::raw('SUM(l.quantity) AS animals'), DB::raw('COUNT(*) AS records'))
            ->groupBy('l.farm_id', 'l.location_id', 'loc.name', 'f.farm_name')->orderByDesc('animals')->orderBy('location')->get()
            ->map(fn ($r) => ['location' => $r->location, 'farm_name' => $r->farm_name, 'animals' => (int) $r->animals, 'records' => (int) $r->records])->all();

        $rows = $base()->join('farms as f', 'f.farm_id', '=', 'l.farm_id')->leftJoin('farm_locations as loc', 'loc.location_id', '=', 'l.location_id')
            ->select('l.tag_code', 'l.name', 'l.species', 'l.breed', 'l.gender', 'l.quantity', 'l.birth_date', 'l.acquisition_date', 'l.health_status',
                     'loc.name as location', 'f.farm_name')
            ->selectSub(DB::table('weight_records as w')->select('w.weight_kg')->whereColumn('w.livestock_id', 'l.livestock_id')->orderByDesc('w.measured_on')->orderByDesc('w.weight_id')->limit(1), 'latest_weight_kg')
            ->orderBy('l.species')->orderBy('l.tag_code')->limit(self::MAX_ROWS + 1)->get();

        return [
            'summary'     => ['total_animals' => array_sum(array_column($bySpecies, 'animals')), 'total_records' => array_sum(array_column($bySpecies, 'records')),
                              'cows' => $bySpecies[0]['animals'], 'goats' => $bySpecies[1]['animals'], 'chickens' => $bySpecies[2]['animals']],
            'by_species'  => $bySpecies,
            'by_age_group' => $byAge,
            'by_location' => $byLocation,
            'animals'     => $rows->take(self::MAX_ROWS)->map(fn ($r) => [
                'tag_code' => $r->tag_code, 'name' => $r->name, 'species' => $r->species, 'breed' => $r->breed, 'gender' => $r->gender,
                'quantity' => (int) $r->quantity, 'birth_date' => $r->birth_date, 'acquisition_date' => $r->acquisition_date,
                'health_status' => $r->health_status, 'location' => $r->location, 'farm_name' => $r->farm_name,
                'latest_weight_kg' => $r->latest_weight_kg !== null ? (float) $r->latest_weight_kg : null,
            ])->values()->all(),
            'truncated'   => $rows->count() > self::MAX_ROWS,
        ];
    }

    /** 04_03: status counts, sick animals needing attention, active disease occurrences, and the period figures. */
    private function health(Request $request, array $filters): array
    {
        $counts = $this->animals($request, $filters)->select('l.health_status', DB::raw('COUNT(*) AS n'))->groupBy('l.health_status')->pluck('n', 'health_status');
        $byStatus = [];
        foreach (self::STATUSES as $status) { $byStatus[$status] = (int) ($counts[$status] ?? 0); }

        $sick = $this->animals($request, $filters)->join('farms as f', 'f.farm_id', '=', 'l.farm_id')->whereIn('l.health_status', self::ATTENTION)
            ->select('l.tag_code', 'l.name', 'l.species', 'l.health_status', 'f.farm_name')
            ->selectSub(DB::table('health_status_history as h')->selectRaw('MAX(h.changed_at)')->whereColumn('h.livestock_id', 'l.livestock_id'), 'since')
            ->selectSub(DB::table('disease_cases as c')->select('c.disease_name')->whereColumn('c.livestock_id', 'l.livestock_id')->where('c.status', '<>', 'RECOVERED')->orderByDesc('c.reported_on')->orderByDesc('c.case_id')->limit(1), 'disease')
            ->orderByDesc('since')->orderBy('l.tag_code')->limit(self::MAX_ROWS)->get()
            ->map(fn ($r) => ['tag_code' => $r->tag_code, 'name' => $r->name, 'species' => $r->species, 'health_status' => $r->health_status,
                              'since' => $r->since, 'disease' => $r->disease, 'farm_name' => $r->farm_name])->all();

        $open = $this->animals($request, $filters)->join('farms as f', 'f.farm_id', '=', 'l.farm_id')
            ->join('disease_cases as c', 'c.livestock_id', '=', 'l.livestock_id')->where('c.status', '<>', 'RECOVERED')
            ->select('c.disease_name', 'c.severity', 'c.status', 'c.reported_on', 'l.tag_code', 'l.name', 'l.species', 'f.farm_name')
            ->orderByRaw("FIELD(c.severity, 'SEVERE', 'MODERATE', 'MILD')")->orderByDesc('c.reported_on')->limit(self::MAX_ROWS)->get();
        $diseases = [];
        foreach ($open as $r) {
            $d = &$diseases[$r->disease_name];
            $d ??= ['disease_name' => $r->disease_name, 'cases' => 0, 'severe' => 0, 'moderate' => 0, 'mild' => 0];
            $d['cases']++; $d[strtolower($r->severity)]++;
            unset($d);
        }

        $cases = fn () => $this->animals($request, $filters)->join('disease_cases as c', 'c.livestock_id', '=', 'l.livestock_id');
        $inspections = $this->between($this->animals($request, $filters)->join('health_inspections as h', 'h.livestock_id', '=', 'l.livestock_id'), 'h.inspected_at', $filters, true)->count();

        return [
            'summary' => ['total' => array_sum($byStatus)] + array_change_key_case($byStatus, CASE_LOWER),
            'by_status' => $byStatus,
            'sick_animals' => $sick,
            'active_diseases' => array_values($diseases),
            'active_cases' => $open->map(fn ($r) => ['disease_name' => $r->disease_name, 'severity' => $r->severity, 'status' => $r->status, 'reported_on' => $r->reported_on,
                                                     'tag_code' => $r->tag_code, 'name' => $r->name, 'species' => $r->species, 'farm_name' => $r->farm_name])->all(),
            'period' => [
                'cases_reported'  => $this->between($cases(), 'c.reported_on', $filters)->count(),
                'cases_recovered' => $this->between($cases()->where('c.status', 'RECOVERED'), 'c.recovered_on', $filters)->count(),
                'inspections'     => $inspections,
            ],
        ];
    }

    /** 04_04: completed (in the period), due soon, scheduled and overdue, with the list of upcoming due dates. */
    private function vaccination(Request $request, array $filters): array
    {
        $today = Carbon::today()->toDateString();

        $doses = $this->between(
            $this->animals($request, $filters)->join('vaccination_records as vr', 'vr.livestock_id', '=', 'l.livestock_id')->join('vaccine_types as v', 'v.vaccine_type_id', '=', 'vr.vaccine_type_id'),
            'vr.administered_on', $filters
        )->select('l.tag_code', 'l.name', 'v.name as vaccine', 'vr.administered_on', 'vr.dosage', 'vr.administered_by', 'vr.booster_due_date')
            ->orderByDesc('vr.administered_on')->orderByDesc('vr.vaccination_id')->limit(self::MAX_ROWS)->get();

        $boosters = fn (string $status) => $this->animals($request, $filters)
            ->join('v_vaccination_status as s', 's.livestock_id', '=', 'l.livestock_id')->join('vaccine_types as v', 'v.vaccine_type_id', '=', 's.vaccine_type_id')->where('s.status', $status)
            ->select('l.tag_code', 'l.name', 'v.name as vaccine', 's.booster_due_date', DB::raw('DATEDIFF(CURDATE(), s.booster_due_date) AS days_overdue'))
            ->orderBy('s.booster_due_date')->orderBy('l.tag_code')->limit(self::MAX_ROWS)->get();
        $dueSoon = $boosters('DUE_SOON');
        $overdue = $boosters('OVERDUE');

        $scheduled = $this->animals($request, $filters)->join('vaccination_appointments as a', 'a.livestock_id', '=', 'l.livestock_id')->join('vaccine_types as v', 'v.vaccine_type_id', '=', 'a.vaccine_type_id')
            ->whereIn('a.status', ['PENDING', 'APPROVED'])->where('a.appointment_date', '>=', $today)
            ->select('l.tag_code', 'l.name', 'v.name as vaccine', 'a.appointment_date', 'a.appointment_time', 'a.status')
            ->orderBy('a.appointment_date')->orderBy('a.appointment_time')->limit(self::MAX_ROWS)->get();

        $upcoming = [];
        foreach ($dueSoon as $r) { $upcoming[] = ['kind' => 'Booster due', 'tag_code' => $r->tag_code, 'name' => $r->name, 'vaccine' => $r->vaccine, 'date' => $r->booster_due_date, 'detail' => 'Due soon']; }
        foreach ($scheduled as $r) { $upcoming[] = ['kind' => 'Appointment', 'tag_code' => $r->tag_code, 'name' => $r->name, 'vaccine' => $r->vaccine, 'date' => $r->appointment_date,
                                                    'detail' => ($r->status === 'APPROVED' ? 'Approved' : 'Pending') . ' at ' . substr($r->appointment_time, 0, 5)]; }
        usort($upcoming, fn ($a, $b) => strcmp($a['date'], $b['date']) ?: strcmp($a['tag_code'], $b['tag_code']));

        return [
            'summary'   => ['completed' => $doses->count(), 'due_soon' => $dueSoon->count(), 'scheduled' => $scheduled->count(), 'overdue' => $overdue->count()],
            'upcoming'  => $upcoming,
            'overdue'   => $overdue->map(fn ($r) => ['tag_code' => $r->tag_code, 'name' => $r->name, 'vaccine' => $r->vaccine, 'booster_due_date' => $r->booster_due_date, 'days_overdue' => (int) $r->days_overdue])->all(),
            'completed' => $doses->map(fn ($r) => ['tag_code' => $r->tag_code, 'name' => $r->name, 'vaccine' => $r->vaccine, 'administered_on' => $r->administered_on,
                                                   'dosage' => $r->dosage, 'administered_by' => $r->administered_by, 'booster_due_date' => $r->booster_due_date])->all(),
        ];
    }

    private function historyRow(object $r): array
    {
        $params = json_decode($r->parameters ?? '{}', true) ?: [];

        return [
            'report_id'    => $r->report_id,
            'type'         => strtolower($r->report_type),
            'report_name'  => $r->report_name,
            'generated_at' => $r->generated_at,
            'filters'      => ['species' => $r->species_filter, 'date_from' => $r->date_from, 'date_to' => $r->date_to, 'farm_id' => $params['farm_id'] ?? null],
        ];
    }
}
