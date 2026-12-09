<?php

namespace App\Http\Controllers\Concerns;

use App\Models\Livestock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The farm-access rule for every health feature (LIMS_01_03_02, 01_03_04):
 * a FARMER only ever reaches animals of their own farm, an ADMIN reaches every farm.
 * Asking for an animal outside your reach gives a 404, so its existence is not revealed.
 */
trait ScopesToFarm
{
    /** v_livestock_overview + location, already restricted to what this user may see. Callers add their own select(). */
    protected function overviewQuery(Request $request)
    {
        $user  = $request->user();
        $query = DB::table('v_livestock_overview as l')
            ->leftJoin('farm_locations as loc', 'loc.location_id', '=', 'l.location_id');

        if ($user->role !== 'ADMIN') {
            $query->where('l.farm_id', $user->farm_id ?? 0);   // no farm yet => matches nothing
        }

        return $query;
    }

    /** One live animal this user may touch, or a 404. */
    protected function findScopedAnimal(Request $request, int $id): Livestock
    {
        $user  = $request->user();
        $query = Livestock::query()->where('livestock_id', $id);

        if ($user->role !== 'ADMIN') {
            $query->where('farm_id', $user->farm_id ?? 0);
        }

        return $query->firstOrFail();
    }

    protected function animalRow(object $r): array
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
