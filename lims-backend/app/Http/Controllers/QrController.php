<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ScopesToFarm;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * QR animal tags (LIMS_03_01_08 to 03_01_13).
 * A tag holds "LIMS:" + a random token (livestock.qr_token), never the animal ID, so tags cannot be guessed.
 */
class QrController extends Controller
{
    use ScopesToFarm;

    private const PREFIX = 'LIMS:';

    /** The text to encode in this animal's printable QR tag. */
    public function tag(Request $request, int $id): JsonResponse
    {
        $animal = $this->findScopedAnimal($request, $id);
        $token  = DB::table('livestock')->where('livestock_id', $animal->livestock_id)->value('qr_token');

        return response()->json(['payload' => self::PREFIX . $token, 'tag_code' => $animal->tag_code, 'name' => $animal->name]);
    }

    /**
     * Scanned (or uploaded) QR text -> the animal. Two different failures, as the requirements ask for an error message:
     *   422  the text is not a LIMS tag at all (unreadable / foreign QR code)
     *   404  it is a LIMS-style tag but no animal this user may see has it (unknown, deleted, or another farm's)
     */
    public function lookup(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:200']]);
        $code = trim($data['code']);

        abort_unless(
            preg_match('/^' . preg_quote(self::PREFIX, '/') . '[0-9a-fA-F-]{36}$/', $code) === 1,
            422,
            'This QR code is not a LIMS animal tag.'
        );

        $token = substr($code, strlen(self::PREFIX));
        $id    = DB::table('livestock')->whereNull('deleted_at')->where('qr_token', $token)->value('livestock_id');

        $row = $id
            ? $this->overviewQuery($request)->select('l.*', 'loc.name as location_name')->where('l.livestock_id', $id)->first()
            : null;

        abort_if(! $row, 404, 'This QR tag was not found in the system.');

        return response()->json(['livestock' => $this->animalRow($row)]);
    }
}
