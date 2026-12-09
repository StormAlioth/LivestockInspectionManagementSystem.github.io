<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A barn, pasture or coop inside a farm. */
class FarmLocation extends Model
{
    protected $table = 'farm_locations';

    protected $primaryKey = 'location_id';

    public $timestamps = false;

    protected $fillable = ['farm_id', 'name', 'location_type'];
}
