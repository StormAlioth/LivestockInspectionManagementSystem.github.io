<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One cow, one goat, or one chicken flock/batch.
 * Deleting only fills deleted_at (LIMS_02_04) so the health history is kept and the tag can be reused.
 * qr_token and active_tag are filled by the database itself, so they are not fillable.
 */
class Livestock extends Model
{
    use SoftDeletes;

    protected $table = 'livestock';

    protected $primaryKey = 'livestock_id';

    protected $fillable = [
        'tag_code', 'name', 'breed', 'gender', 'quantity',
        'birth_date', 'birth_date_is_estimated', 'acquisition_date',
    ];

    protected function casts(): array
    {
        return [
            'birth_date'              => 'date:Y-m-d',
            'acquisition_date'        => 'date:Y-m-d',
            'birth_date_is_estimated' => 'boolean',
        ];
    }
}
