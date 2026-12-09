<?php

namespace App\Support;

/**
 * What an animal's health status should be, given its disease cases (LIMS_03_03_10).
 * A plain function with no database in it, so the rules can be tested on their own.
 *
 *   open cases = cases whose status is WARNING or UNDER_TREATMENT (not RECOVERED)
 *
 *   - an open case under treatment      -> UNDER_TREATMENT
 *   - otherwise an open "warning" case  -> SICK
 *   - QUARANTINED is kept while any case is open (quarantine is a decision someone made; a case must not undo it)
 *   - no open case left: SICK / UNDER_TREATMENT / QUARANTINED go back to HEALTHY;
 *     HEALTHY and UNDER_OBSERVATION stay as they are (observation is set by inspections, not by cases)
 */
class HealthStatusRules
{
    public const ATTENTION = ['SICK', 'UNDER_TREATMENT', 'QUARANTINED'];

    /** @param string[] $openCaseStatuses statuses of the animal's cases that are not RECOVERED */
    public static function target(string $currentStatus, array $openCaseStatuses): string
    {
        if ($openCaseStatuses === []) {
            return in_array($currentStatus, self::ATTENTION, true) ? 'HEALTHY' : $currentStatus;
        }

        if ($currentStatus === 'QUARANTINED') {
            return 'QUARANTINED';
        }

        return in_array('UNDER_TREATMENT', $openCaseStatuses, true) ? 'UNDER_TREATMENT' : 'SICK';
    }
}
