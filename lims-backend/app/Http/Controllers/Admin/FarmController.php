<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Support\Audit;
use App\Support\FarmRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Farm details. ADMIN-only: farmers have no route to any of this, including the owner's ID number.
 * Every farm records who created it and who last edited it, with the times.
 */
class FarmController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search'   => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Farm::query()
            ->select('farms.*')
            ->selectSub(DB::table('users')->selectRaw('COUNT(*)')->whereColumn('users.farm_id', 'farms.farm_id'), 'farmers_count')
            ->selectSub(DB::table('livestock')->selectRaw('COUNT(*)')->whereColumn('livestock.farm_id', 'farms.farm_id')->whereNull('livestock.deleted_at'), 'livestock_count');

        if (! empty($filters['search'])) {
            $like = '%' . addcslashes($filters['search'], '%_\\') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('farms.farm_name', 'like', $like)
                  ->orWhere('farms.owner_name', 'like', $like)
                  ->orWhere('farms.address', 'like', $like);
            });
        }

        return response()->json(
            $query->orderBy('farms.farm_name')->paginate($filters['per_page'] ?? 15)
        );
    }

    public function show(int $id): JsonResponse
    {
        $farm = Farm::findOrFail($id);

        $names = DB::table('users')->whereIn('user_id', array_filter([$farm->created_by, $farm->updated_by]))
            ->pluck('full_name', 'user_id');

        $farmers = DB::table('users')->where('farm_id', $farm->farm_id)
            ->orderBy('full_name')->get(['user_id', 'full_name', 'username', 'account_status']);

        return response()->json(['farm' => array_merge($farm->toArray(), [
            'created_by_name' => $names[$farm->created_by] ?? null,
            'updated_by_name' => $farm->updated_by ? ($names[$farm->updated_by] ?? null) : null,
            'farmers'         => $farmers,
        ])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(FarmRules::fields($request), FarmRules::MESSAGES);

        $farm = new Farm();
        $farm->fill($data);
        $farm->created_by = $request->user()->user_id;
        $farm->save();

        Audit::log($request, 'CREATE_FARM', 'farms', $farm->farm_id, ['farm_name' => $farm->farm_name]);

        return response()->json(['farm' => $farm->fresh()], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $farm = Farm::findOrFail($id);
        $data = $request->validate(FarmRules::fields($request, '', $farm->farm_id), FarmRules::MESSAGES);

        $farm->fill($data);

        // What changed. The owner's ID number is personal data, so the log only says it changed.
        $changes = [];
        foreach ($farm->getDirty() as $field => $new) {
            $changes[$field] = $field === 'owner_id_number' ? 'changed' : [$farm->getOriginal($field), $new];
        }

        if ($changes) {
            $farm->updated_by = $request->user()->user_id;
            $farm->save();
            Audit::log($request, 'UPDATE_FARM', 'farms', $farm->farm_id, ['changed' => $changes]);
        }

        return response()->json(['farm' => $farm->fresh()]);
    }
}
