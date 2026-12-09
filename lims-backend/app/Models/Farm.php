<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A farm and its owner. Created and edited by ADMINS only (LIMS farm rules).
 * created_by / updated_by are set by the controller, never from user input.
 */
class Farm extends Model
{
    protected $table = 'farms';

    protected $primaryKey = 'farm_id';

    protected $fillable = ['farm_name', 'address', 'owner_name', 'owner_contact_number', 'owner_id_number'];
}
