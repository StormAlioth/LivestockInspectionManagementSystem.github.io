<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** The five farm fields an admin must enter, shared by "new farm" and "new user with a new farm". */
class FarmRules
{
    /**
     * @param string   $prefix       '' for the farm form, 'farm.' when the farm is nested inside a user form
     * @param int|null $ignoreFarmId the farm being edited (so it does not clash with itself)
     */
    public static function fields(Request $request, string $prefix = '', ?int $ignoreFarmId = null): array
    {
        return [
            $prefix . 'farm_name' => [
                'bail', 'required', 'string', 'max:150',
                // The same owner may not register the same farm name twice (matches the database's unique key).
                function (string $attribute, mixed $value, \Closure $fail) use ($request, $prefix, $ignoreFarmId) {
                    $ownerId = $request->input($prefix . 'owner_id_number');
                    if ($ownerId === null) {
                        return;
                    }
                    $query = DB::table('farms')->where('farm_name', $value)->where('owner_id_number', $ownerId);
                    if ($ignoreFarmId !== null) {
                        $query->where('farm_id', '<>', $ignoreFarmId);
                    }
                    if ($query->exists()) {
                        $fail('A farm with this name and owner ID number is already recorded.');
                    }
                },
            ],
            $prefix . 'address'              => ['required', 'string', 'max:1000'],
            $prefix . 'owner_name'           => ['required', 'string', 'max:150'],
            $prefix . 'owner_contact_number' => ['required', 'string', 'regex:/^[0-9+()\- ]{7,20}$/'],
            $prefix . 'owner_id_number'      => ['required', 'string', 'regex:/^[A-Za-z0-9-]{6,30}$/'],
        ];
    }

    public const MESSAGES = [
        'owner_contact_number.regex' => 'Enter a valid phone number (digits, spaces, + ( ) - only).',
        'farm.owner_contact_number.regex' => 'Enter a valid phone number (digits, spaces, + ( ) - only).',
        'owner_id_number.regex' => 'The ID number may only contain letters, digits and dashes (6 to 30 characters).',
        'farm.owner_id_number.regex' => 'The ID number may only contain letters, digits and dashes (6 to 30 characters).',
    ];
}
