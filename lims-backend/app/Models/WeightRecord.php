<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WeightRecord extends Model
{
    protected $table = 'weight_records';

    protected $primaryKey = 'weight_id';

    public const UPDATED_AT = null;   // this table only has created_at

    protected $fillable = ['livestock_id', 'weight_kg', 'measured_on', 'recorded_by', 'notes'];
}
